import type { WorkTextMaterial } from './work-text-materials'

const number = (text: string): number => Number(text.replace(/,/g, ''))

/** Every number a text holds. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((found) => number(found[0]))
}

/**
 * What a table material adds up to, computed here so the writer need not derive it: the rows of each sheet and
 * the sum of each column of numbers. `lines` go into the prompt as facts; `numbers` are figures it may then say.
 */
export function tableFacts(materials: readonly WorkTextMaterial[]): {
  lines: string[]
  numbers: number[]
} {
  const lines: string[] = []
  const numbers: number[] = []
  for (const material of materials) {
    const comma = /\.csv$/i.test(material.name)
    if (!material.text || !(comma || /\.(?:xlsx|tsv)$/i.test(material.name))) {
      continue
    }
    for (const sheet of material.text.split(/\n\n(?=\[시트: )/)) {
      const rows = sheet
        .split('\n')
        .filter((line) => line.trim() && !line.startsWith('[시트: '))
        .map((line) => line.split(comma ? ',' : '\t').map((cell) => cell.trim()))
      const [header, ...body] = rows
      if (!header || body.length < 2) {
        continue
      }
      const sums = header.flatMap((name, column) => {
        const cells = body.map((row) => row[column] ?? '').filter((cell) => cell !== '')
        const numeric = cells.filter((cell) => /^-?\d[\d,]*(?:\.\d+)?$/.test(cell))
        // A column of numbers, not of dates or codes: nearly every filled cell is a plain number.
        return name && numeric.length >= 2 && numeric.length >= cells.length - 1
          ? [{ name, sum: numeric.reduce((total, cell) => total + number(cell), 0) }]
          : []
      })
      numbers.push(body.length, ...sums.map((entry) => entry.sum))
      lines.push(
        `- ${material.name}: 행 ${body.length}개${sums.map((entry) => `, 「${entry.name}」 열의 합 ${entry.sum.toLocaleString('ko-KR')}`).join('')}`
      )
    }
  }
  return { lines, numbers }
}

/**
 * Whether a figure is one the inputs hold, or one simple step from them: a sum, a difference, a product, a
 * share or a ratio of two of them. Anything else was made up.
 */
export function figureCheck(
  given: string,
  computed: readonly number[] = []
): (n: number) => boolean {
  const known = [...new Set([...numbersIn(given), ...computed])].slice(0, 600)
  const has = new Set(known)
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.051
  return (n) =>
    has.has(n) ||
    known.some(
      (a) =>
        has.has(n - a) ||
        has.has(n + a) ||
        (a !== 0 && has.has(n / a)) ||
        (a !== 0 && has.has((n * 100) / a)) ||
        known.some((b) => b !== 0 && (near((a / b) * 100, n) || near(a / b, n)))
    )
}

/** A count, an amount or a share: a figure that states a fact. Dates, times and deadlines are not such figures. */
const FIGURE =
  /(\d[\d,]*(?:\.\d+)?)\s*(?:건|개|명|원|만\s*원|억|%|퍼센트|배|장|부|곳|종|대|차례|번째|위)/g

/** The figures in `said` that are neither given nor one step from what is given, as they are written. */
export function inventedFigures(said: string, allowed: (n: number) => boolean): string[] {
  return [...said.matchAll(FIGURE)].flatMap((found) => {
    const n = number(found[1])
    // One or two of something is a way of speaking (「한 번 더」, 「2명이 나눠」), not a reported figure.
    return n > 2 && !allowed(n) ? [found[0]] : []
  })
}

/** A text without the sentences that hold one of `phrases`. */
export function withoutSentences(text: string, phrases: readonly string[]): string {
  return text
    .split(/(?<=[.?!])\s+/)
    .filter((sentence) => !phrases.some((phrase) => sentence.includes(phrase)))
    .join(' ')
}

const WEEKDAYS = '일월화수목금토'

function weekdayOf(month: number, day: number, near: string): string {
  const [year, nearMonth] = near.split('-').map(Number)
  // A date in January or February said in November or December is next year's.
  const inYear = nearMonth >= 11 && month <= 2 ? year + 1 : year
  return WEEKDAYS[new Date(inYear, month - 1, day).getDay()]
}

/** A date said with a weekday the calendar does not give it is said with the calendar's: the date wins. */
export function withCalendarWeekdays(text: string, near: string): string {
  return text
    .replace(
      /(\d{1,2})월(\s*)(\d{1,2})일(\s*\(?)([일월화수목금토])(요일|\))/g,
      (_whole, month: string, gap: string, day: string, open: string, _said, close: string) =>
        `${month}월${gap}${day}일${open}${weekdayOf(Number(month), Number(day), near)}${close}`
    )
    .replace(
      /([일월화수목금토])(요일(?:인)?\s*)(\d{1,2})월(\s*)(\d{1,2})일/g,
      (_whole, _said, between: string, month: string, gap: string, day: string) =>
        `${weekdayOf(Number(month), Number(day), near)}${between}${month}월${gap}${day}일`
    )
}

/** Every date carries its weekday, so one text does not say some dates with it and some without: 12월 10일(목). */
export function withEveryWeekday(text: string, near: string): string {
  return text.replace(
    /(?<![일월화수목금토]요일(?:인)?\s*)(?<!\d)(\d{1,2})월 (\d{1,2})일(?!\s*\(?[일월화수목금토](?:요일|\)))/g,
    (whole, month: string, day: string) =>
      Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31
        ? `${whole}(${weekdayOf(Number(month), Number(day), near)})`
        : whole
  )
}

/** The days around `near` (YYYY-MM-DD) with their weekdays, for the writer to read dates from. */
export function calendarLines(near: string, before = 7, after = 21): string {
  const [year, month, day] = near.split('-').map(Number)
  return Array.from({ length: before + after + 1 }, (_, index) => {
    const date = new Date(year, month - 1, day - before + index)
    return `${date.getMonth() + 1}월 ${date.getDate()}일(${WEEKDAYS[date.getDay()]})`
  }).join(', ')
}

/** 2026-12-03 in a sentence as people write it: 12월 3일. */
export function withKoreanDates(text: string): string {
  return text.replace(
    /(?<![\w.-])\d{4}-(\d{2})-(\d{2})(?![\w.-])/g,
    (_whole, month: string, day: string) => `${Number(month)}월 ${Number(day)}일`
  )
}

const FENCE = /^(`{3,}|~{3,})[\s\S]*?^\1\s*$/gm

/** The tables and code blocks of a markdown document: where its own computed numbers stand. */
export function tablesOf(markdown: string): string {
  const fenced = markdown.match(FENCE) ?? []
  const rows = markdown
    .replace(FENCE, '')
    .split('\n')
    .filter((line) => line.trimStart().startsWith('|'))
  return [...fenced, ...rows].join('\n')
}

/** A markdown document with `change` applied to its sentences only: tables and code blocks stay as written. */
export function inProse(markdown: string, change: (line: string) => string): string {
  let fenced = false
  return markdown
    .split('\n')
    .map((line) => {
      if (/^(`{3,}|~{3,})/.test(line)) {
        fenced = !fenced
        return line
      }
      return fenced || line.trimStart().startsWith('|') ? line : change(line)
    })
    .join('\n')
}

const TO_CONFIRM = '## 확인이 필요한 것'

/**
 * The document with the sentences that state a made-up figure taken out of its text and listed under what must
 * be confirmed, each as it was written. Null when a section would be left empty by it.
 */
export function figuresToConfirm(markdown: string, figures: readonly string[]): string | null {
  const moved: string[] = []
  const kept = inProse(markdown, (line) => {
    if (line.startsWith('#') || !figures.some((figure) => line.includes(figure))) {
      return line
    }
    const [, lead, text] = /^(\s*(?:[-*]|\d+\.)\s+|\s*>\s*)?(.*)$/.exec(line) ?? ['', '', line]
    const sentences = text.split(/(?<=[.?!])\s+/)
    moved.push(
      ...sentences.filter((sentence) => figures.some((figure) => sentence.includes(figure)))
    )
    const rest = sentences.filter(
      (sentence) => !figures.some((figure) => sentence.includes(figure))
    )
    return rest.length > 0 ? `${lead ?? ''}${rest.join(' ')}` : '\u0000'
  })
    .split('\n')
    .filter((line) => line !== '\u0000')
    .join('\n')
  if (moved.length === 0) {
    return null
  }
  // The heading says what the list is: each line is the sentence as it was written.
  const listed = moved.map((sentence) => `- ${sentence}`).join('\n')
  return kept.includes(TO_CONFIRM)
    ? kept.replace(TO_CONFIRM, `${TO_CONFIRM}\n\n${listed}`)
    : `${kept.trimEnd()}\n\n${TO_CONFIRM}\n\n${listed}`
}
