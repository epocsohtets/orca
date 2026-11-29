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

/** Reads a settlement sheet: sums per category, flags the amounts out of line, writes the result beside it. */
export function summarizeSettlement(
  sourceName: string,
  bytes: Uint8Array,
  rule: SettlementOutlierRule
): { summary: Omit<SettlementSummary, 'resultPath'>; result: Uint8Array } {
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
  const memoCol = pick(header, ['내용', '적요', '사용처', '거래처', '내역'])
  if (amountCol < 0 || categoryCol < 0) {
    throw new Error(`${sourceName}에서 금액 열이나 분류 열을 찾지 못했습니다.`)
  }
  const rows = body
    .map((row, index) => ({
      line: headerAt + index + 2,
      date: dateCol < 0 ? '' : dateLabel(row[dateCol]),
      category: String(row[categoryCol] ?? '').trim() || '분류 없음',
      memo: memoCol < 0 ? '' : String(row[memoCol] ?? '').trim(),
      amount: amountOf(row[amountCol])
    }))
    .filter((row) => row.amount !== 0)
  const byCategory = new Map<string, { count: number; sum: number }>()
  for (const row of rows) {
    const entry = byCategory.get(row.category) ?? { count: 0, sum: 0 }
    byCategory.set(row.category, { count: entry.count + 1, sum: entry.sum + row.amount })
  }
  const categories = [...byCategory]
    .map(([name, { count, sum }]) => ({ name, count, sum }))
    .sort((a, b) => b.sum - a.sum)
  const totals = new Map(categories.map((entry) => [entry.name, entry]))
  // Against the other rows of its category, so a large amount does not raise the bar it is measured by.
  const outliers = rows.flatMap((row) => {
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
                ? `${row.category} 다른 줄 평균 ${others.toLocaleString('ko-KR')}원의 ${(row.amount / others).toFixed(1)}배`
                : `한 건 ${rule.won.toLocaleString('ko-KR')}원 넘음`
          }
        ]
      : []
  })
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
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
          ['합계', rows.length, total]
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
      ruleText
    },
    result
  }
}

/** The newest workbook a person put in the folder: not one this step wrote, not Excel's lock file. */
async function sourceWorkbook(folder: string): Promise<string | null> {
  const names = (await readdir(folder)).filter(
    (name) =>
      /\.xlsx$/i.test(name) &&
      !name.startsWith('~$') &&
      !basename(name, extname(name)).endsWith(RESULT_SUFFIX)
  )
  const dated = await Promise.all(
    names.map(async (name) => ({ name, at: (await stat(join(folder, name))).mtimeMs }))
  )
  return dated.sort((a, b) => b.at - a.at)[0]?.name ?? null
}

/** The task agent's settlement step: reads the folder's workbook and writes its result beside it. */
export async function summarizeSettlementFolder(
  folder: string,
  rule: SettlementOutlierRule
): Promise<SettlementSummary | null> {
  const name = await sourceWorkbook(folder)
  if (!name) {
    return null
  }
  const { summary, result } = summarizeSettlement(name, await readFile(join(folder, name)), rule)
  const resultPath = join(folder, summary.resultName)
  await writeFile(resultPath, result)
  return { ...summary, resultPath }
}
