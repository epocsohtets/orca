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
