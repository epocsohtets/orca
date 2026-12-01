import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { readWorkbook, writeWorkbook, type Cell } from './xlsx-workbook'
import type {
  SettlementOutlierRule,
  SettlementSummary
} from '../../shared/task-agent/task-agent-types'

const RESULT_SUFFIX = ' 정리'

const pick = (header: string[], words: string[]): number =>
  header.findIndex((name) => words.some((word) => name.includes(word)))

/**
 * A ratio that is over `times`, with as few decimals as still show it over: 3.05 beside a rule of 3 is 「3.05」,
 * never 「3.0」, which would read as not over.
 */
export function timesText(ratio: number, times: number): string {
  const digits = [1, 2, 3].find((count) => Number(ratio.toFixed(count)) > times) ?? 3
  return ratio.toFixed(digits)
}

/** An Excel serial day (1900 system) or a written date, as 11월 14일. */
function dateLabel(value: Cell): string {
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const date = new Date(Date.UTC(1899, 11, 30) + value * 86_400_000)
    return `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일`
  }
  const match = /(\d{4})[-./](\d{1,2})[-./](\d{1,2})/.exec(String(value ?? ''))
  return match ? `${Number(match[2])}월 ${Number(match[3])}일` : String(value ?? '')
}

const amountOf = (value: Cell): number =>
  typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^\d.-]/g, '')) || 0

type SettlementRow = {
  line: number
  date: string
  category: string
  memo: string
  amount: number
  count: number
}

/** A settlement sheet's expense rows; `counted` when it is a summary whose rows each carry a count (건수). */
function readSettlementRows(
  sourceName: string,
  bytes: Uint8Array
): { rows: SettlementRow[]; counted: boolean; dated: boolean } {
  const sheet = readWorkbook(bytes).find((entry) => entry.rows.some((row) => row.length > 1))
  if (!sheet) {
    throw new Error(`${sourceName}에 읽을 표가 없습니다.`)
  }
  // The header is the first row with three or more filled cells.
  const headerAt = sheet.rows.findIndex((row) => row.filter((cell) => cell !== null).length >= 3)
  const header = (sheet.rows[headerAt] ?? []).map((cell) => String(cell ?? '').trim())
  const body = sheet.rows.slice(headerAt + 1).filter((row) => row.some((cell) => cell !== null))
  const amountCol = pick(header, ['금액', '합계', '비용'])
  const categoryCol = pick(header, ['분류', '구분', '카테고리', '항목', '계정'])
  const dateCol = pick(header, ['일자', '날짜', '사용일'])
  // What a line was for is written under many names, and a sheet may have two such columns with one left empty.
  const memoCols = header.flatMap((name, index) =>
    /내용|적요|사용처|이용처|가맹점|상호|거래처|내역|비고/.test(name) ? [index] : []
  )
  // A summary sheet says how many expenses each of its rows stands for.
  const countCol = pick(header, ['건수'])
  if (amountCol < 0 || categoryCol < 0) {
    throw new Error(`${sourceName}에서 금액 열이나 분류 열을 찾지 못했습니다.`)
  }
  const rows = body
    .map((row, index) => ({
      // The data row, counted as 「N줄을 읽어」 counts them: the header is not a line.
      line: index + 1,
      date: dateCol < 0 ? '' : dateLabel(row[dateCol]),
      category: String(row[categoryCol] ?? '').trim() || '분류 없음',
      memo:
        memoCols.map((col) => String(row[col] ?? '').trim()).find((text) => text.length > 0) ?? '',
      amount: amountOf(row[amountCol]),
      count: countCol < 0 ? 1 : amountOf(row[countCol]) || 1
    }))
    // A sheet's own total row is not an expense.
    .filter((row) => row.amount !== 0 && !/^(합계|총계|총합계|소계|계)$/.test(row.category))
  return { rows, counted: countCol >= 0, dated: dateCol >= 0 }
}

/** Reads a settlement sheet: sums per category, flags the amounts out of line, writes the result beside it. */
export function summarizeSettlement(
  sourceName: string,
  bytes: Uint8Array,
  rule: SettlementOutlierRule
): { summary: Omit<SettlementSummary, 'resultPath'>; result: Uint8Array } {
  const { rows, counted } = readSettlementRows(sourceName, bytes)
  const byCategory = new Map<string, { count: number; sum: number }>()
  for (const row of rows) {
    const entry = byCategory.get(row.category) ?? { count: 0, sum: 0 }
    byCategory.set(row.category, { count: entry.count + row.count, sum: entry.sum + row.amount })
  }
  const categories = [...byCategory]
    .map(([name, { count, sum }]) => ({ name, count, sum }))
    .sort((a, b) => b.sum - a.sum)
  const totals = new Map(categories.map((entry) => [entry.name, entry]))
  // Against the other rows of its category, so a large amount does not raise the bar it is measured by.
  const outliers = (counted ? [] : rows).flatMap(({ line, date, category, memo, amount }) => {
    const row = { line, date, category, memo, amount }
    const { count, sum } = totals.get(row.category) ?? { count: 1, sum: row.amount }
    const others = count > 1 ? Math.round((sum - row.amount) / (count - 1)) : 0
    const flagged =
      rule.kind === 'average'
        ? others > 0 && row.amount > others * rule.times
        : row.amount > rule.won
    return flagged
      ? [
          {
            ...row,
            reason:
              rule.kind === 'average'
                ? `${row.category} 다른 줄 평균 ${others.toLocaleString('ko-KR')}원의 ${timesText(row.amount / others, rule.times)}배`
                : `한 건 ${rule.won.toLocaleString('ko-KR')}원 넘음`
          }
        ]
      : []
  })
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  const count = rows.reduce((sum, row) => sum + row.count, 0)
  const ruleText =
    rule.kind === 'average'
      ? `같은 분류 다른 줄 평균의 ${rule.times}배를 넘는 금액`
      : `한 건 ${rule.won.toLocaleString('ko-KR')}원을 넘는 금액`
  const result = writeWorkbook(
    [
      {
        name: '요약',
        rows: [
          ['항목', '값'],
          ['원본 파일', sourceName],
          ['읽은 줄', rows.length],
          ['합계(원)', total],
          ['분류', categories.length],
          ['이상값 기준', ruleText],
          ['이상값', outliers.length]
        ]
      },
      {
        name: '분류별 합계',
        rows: [
          ['분류', '건수', '합계(원)'],
          ...categories.map((entry): Cell[] => [entry.name, entry.count, entry.sum]),
          ['합계', count, total]
        ]
      },
      {
        name: '이상값',
        rows: [
          ['엑셀 행 번호', '일자', '분류', '내용', '금액(원)', '사유'],
          ...outliers.map((row): Cell[] => [
            row.line,
            row.date,
            row.category,
            row.memo,
            row.amount,
            row.reason
          ])
        ]
      }
    ],
    (sheetIndex, row, col, value) =>
      row === 0
        ? 'bold'
        : typeof value === 'number' &&
            !(sheetIndex === 2 && col === 0) &&
            !(sheetIndex === 0 && row === 2)
          ? 'amount'
          : 'plain'
  )
  return {
    summary: {
      sourceName,
      resultName: `${basename(sourceName, extname(sourceName))}${RESULT_SUFFIX}.xlsx`,
      rowCount: rows.length,
      total,
      categories,
      outliers,
      ruleText,
      ...(counted ? { counted } : {})
    },
    result
  }
}

/**
 * The workbook to read among those a person put in the folder (not one this step wrote, not Excel's lock file):
 * the one that holds the expenses line by line, before a summary of them; of the same kind, the newest. With it,
 * the folder's summary sheet when the one read is a line list.
 */
async function sourceWorkbooks(
  folder: string
): Promise<{ name: string; bytes: Uint8Array; check?: SettlementSummary['check'] } | null> {
  const names = (await readdir(folder)).filter(
    (name) =>
      /\.xlsx$/i.test(name) &&
      !name.startsWith('~$') &&
      !basename(name, extname(name)).endsWith(RESULT_SUFFIX)
  )
  const books = await Promise.all(
    names.map(async (name) => {
      const path = join(folder, name)
      const [bytes, { mtimeMs }] = await Promise.all([readFile(path), stat(path)])
      try {
        return { name, bytes, at: mtimeMs, ...readSettlementRows(name, bytes) }
      } catch {
        // Not a settlement sheet: read only when nothing else is there, and its error is then the answer.
        return { name, bytes, at: mtimeMs, rows: null, counted: false, dated: false }
      }
    })
  )
  const rank = (book: (typeof books)[number]): number =>
    !book.rows ? 0 : book.counted ? 1 : book.dated ? 3 : 2
  const [source] = books.toSorted((a, b) => rank(b) - rank(a) || b.at - a.at)
  if (!source) {
    return null
  }
  const summary = source.counted ? undefined : books.find((book) => book.rows && book.counted)
  return {
    name: source.name,
    bytes: source.bytes,
    ...(summary?.rows
      ? {
          check: {
            sourceName: summary.name,
            count: summary.rows.reduce((sum, row) => sum + row.count, 0),
            total: summary.rows.reduce((sum, row) => sum + row.amount, 0)
          }
        }
      : {})
  }
}

/** The task agent's settlement step: reads the folder's workbook and writes its result beside it. */
export async function summarizeSettlementFolder(
  folder: string,
  rule: SettlementOutlierRule
): Promise<SettlementSummary | null> {
  const source = await sourceWorkbooks(folder)
  if (!source) {
    return null
  }
  const { summary, result } = summarizeSettlement(source.name, source.bytes, rule)
  const resultPath = join(folder, summary.resultName)
  await writeFile(resultPath, result)
  return { ...summary, resultPath, ...(source.check ? { check: source.check } : {}) }
}
