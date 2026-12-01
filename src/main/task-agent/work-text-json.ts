import type { WorkTextResult } from '../../shared/task-agent/work-text-types'
import type { ClaudeTextRun } from './claude-text-run'

/** Said to every call: what kind of writer this is and what a usable answer looks like. */
export const WORK_TEXT_SYSTEM = [
  '당신은 한국 회사에서 사무 업무를 대신 해 주는 에이전트입니다. 받은 자료만으로 실제 업무 문서를 씁니다.',
  '- 한국어 「합니다」체로 씁니다. 한 문장에는 한 가지만 담습니다.',
  '- 받은 자료에 없는 사실, 수치, 사람 이름, 날짜를 지어내지 않습니다.',
  '- 어느 업무에나 붙일 수 있는 일반론을 쓰지 않습니다. 이 업무의 낱말과 자료의 내용으로 씁니다.',
  '- 답은 요청한 JSON 객체 하나뿐입니다. 코드 블록 표시도, 앞뒤 설명도 붙이지 않습니다.'
].join('\n')

/** The JSON object in a reply, with or without a code fence around it; null when there is none. */
export function parseJsonReply(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) {
    return null
  }
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

/** A sentence with a particle glued after its full stop (「…확인합니다.는」): the mark of text pasted into a frame. */
export function gluedParticle(text: string): string | null {
  return /[^\s.?!]+[.?!](?:은|는|을|를|입니다)(?=[\s.,]|$)/m.exec(text)?.[0] ?? null
}

/** A heading with nothing under it before the next heading of its level or above, or the end. */
export function emptySection(markdown: string): string | null {
  // A template shown inside a code fence has headings that are content, not sections of this document.
  const lines = markdown.replace(/^(`{3,}|~{3,})[\s\S]*?^\1\s*$/gm, '(code)').split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const level = /^(#{1,6})\s/.exec(lines[index])?.[1].length
    if (!level || level === 1) {
      continue
    }
    const next = lines.slice(index + 1).find((line) => line.trim())
    const nextLevel = next ? /^(#{1,6})\s/.exec(next)?.[1].length : undefined
    if (next === undefined || (nextLevel !== undefined && nextLevel <= level)) {
      return lines[index].trim()
    }
  }
  return null
}

/** A markdown text without its code fences and table rows: the sentences a person reads as prose. */
export function proseOf(markdown: string): string {
  return markdown
    .replace(/^(`{3,}|~{3,})[\s\S]*?^\1\s*$/gm, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('|'))
    .join('\n')
}

/** A date written 2026-12-03 in a sentence: people write 12월 3일; the ISO form belongs to tables and file names. */
export function isoDateInProse(markdown: string): string | null {
  return /(?<![\w.-])\d{4}-\d{2}-\d{2}(?![\w.-])/.exec(proseOf(markdown))?.[0] ?? null
}

const WEEKDAYS = '일월화수목금토'

/**
 * A date said with the wrong weekday (「수요일 12월 3일」 when the 3rd is a Thursday), in the year of `near`
 * (YYYY-MM-DD); a date in its first two months said in December is next year's.
 */
export function wrongWeekday(text: string, near: string): string | null {
  const [year, nearMonth] = near.split('-').map(Number)
  const said = [
    ...[...text.matchAll(/(\d{1,2})월\s*(\d{1,2})일\s*\(?([일월화수목금토])(?:요일|\))/g)].map(
      (found) => ({ whole: found[0], month: found[1], day: found[2], weekday: found[3] })
    ),
    ...[...text.matchAll(/([일월화수목금토])요일(?:인)?\s*(\d{1,2})월\s*(\d{1,2})일/g)].map(
      (found) => ({ whole: found[0], month: found[2], day: found[3], weekday: found[1] })
    )
  ]
  for (const date of said) {
    const month = Number(date.month)
    const inYear = nearMonth >= 11 && month <= 2 ? year + 1 : year
    if (WEEKDAYS[new Date(inYear, month - 1, Number(date.day)).getDay()] !== date.weekday) {
      return date.whole
    }
  }
  return null
}

/** A blank left for the reader to fill in (「○○팀」, 「___」) where the writer did not know the word. */
export function blankLeftIn(markdown: string): string | null {
  return /[○□]{2,}|_{3,}|(?<![A-Za-z])[OX]{2,3}(?![A-Za-z])/.exec(proseOf(markdown))?.[0] ?? null
}

const FILE_NAME =
  /[\w가-힣·~-]+\.(?:xlsx|xls|csv|tsv|md|txt|pdf|docx|pptx|hwp|eml|msg)(?![\w가-힣])/gi

/** The first file a text names that nothing it was given names: a file the writer made up. */
export function unknownFileName(text: string, given: string): string | null {
  const known = new Set((given.match(FILE_NAME) ?? []).map((name) => name.normalize('NFC')))
  return (text.match(FILE_NAME) ?? []).find((name) => !known.has(name.normalize('NFC'))) ?? null
}

export const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export type Checked<T> = { value: T } | { problem: string }

/**
 * One answer as checked JSON. An answer that is not valid is asked for once more with what was wrong; a second
 * one that is not valid is a failure, never a text made here in its place.
 */
export async function runCheckedJson<T>(
  run: ClaudeTextRun,
  request: {
    prompt: string
    check: (json: unknown) => Checked<T>
    onText?: (soFar: string) => void
  }
): Promise<WorkTextResult<T>> {
  let prompt = request.prompt
  let ms = 0
  let inputTokens = 0
  let outputTokens = 0
  let problem = ''
  for (let call = 1; call <= 2; call += 1) {
    const outcome = await run({ system: WORK_TEXT_SYSTEM, prompt, onText: request.onText })
    if (!outcome.ok) {
      return outcome
    }
    ms += outcome.usage.ms
    inputTokens += outcome.usage.inputTokens
    outputTokens += outcome.usage.outputTokens
    const json = parseJsonReply(outcome.text)
    const checked: Checked<T> =
      json === null ? { problem: 'JSON 객체가 아닙니다' } : request.check(json)
    if ('value' in checked) {
      return {
        ok: true,
        value: checked.value,
        usage: { model: outcome.usage.model, ms, inputTokens, outputTokens, calls: call }
      }
    }
    problem = checked.problem
    console.warn(`[work-text] answer ${call} was not usable: ${problem}`)
    prompt = `${request.prompt}\n\n<앞선 답의 문제>\n앞선 답은 쓸 수 없었습니다: ${problem}. 같은 요청에 이 문제를 고쳐 다시 답합니다.\n</앞선 답의 문제>`
  }
  return { ok: false, error: { kind: 'invalid', message: problem } }
}
