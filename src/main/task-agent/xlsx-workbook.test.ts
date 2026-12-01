import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readWorkbook, writeWorkbook } from './xlsx-workbook'
import { summarizeSettlement, summarizeSettlementFolder, timesText } from './settlement-workbook'

describe('xlsx workbook', () => {
  it('reads back what it wrote: Hangul, XML characters, numbers and gaps', () => {
    const sheets = [
      {
        name: '요약 & 합계',
        rows: [
          ['분류', '금액 <원>'],
          ['식대 "점심"', 12_500.5],
          [null, 3]
        ]
      },
      { name: '둘째', rows: [['', null, 'C1']] }
    ]
    expect(readWorkbook(writeWorkbook(sheets))).toEqual([
      {
        name: '요약 & 합계',
        rows: [
          ['분류', '금액 <원>'],
          ['식대 "점심"', 12_500.5],
          [null, 3]
        ]
      },
      { name: '둘째', rows: [[null, null, 'C1']] }
    ])
  })

  it('sums per category and flags the amount out of line', () => {
    const rows = [
      ['일자', '분류', '내용', '금액'],
      ...Array.from({ length: 9 }, (_, i) => [`2026-11-0${i + 1}`, '식대', '점심', 10_000]),
      ['2026-11-20', '식대', '거래처 만찬', 900_000],
      ['2026-11-21', '교통비', '택시', 20_000]
    ]
    const { summary, result } = summarizeSettlement(
      '11월.xlsx',
      writeWorkbook([{ name: 's', rows }]),
      {
        kind: 'average',
        times: 3
      }
    )
    expect(summary.total).toBe(1_010_000)
    expect(summary.categories.map((c) => [c.name, c.count, c.sum])).toEqual([
      ['식대', 10, 990_000],
      ['교통비', 1, 20_000]
    ])
    expect(summary.outliers.map((o) => [o.line, o.memo, o.date])).toEqual([
      [11, '거래처 만찬', '11월 20일']
    ])
    expect(readWorkbook(result).map((sheet) => sheet.name)).toEqual([
      '요약',
      '분류별 합계',
      '이상값'
    ])
  })

  it('shows how many times over the rule an amount is with digits that agree with the rule', () => {
    // 30,500 beside two lines of 10,000: 3.05 times, flagged as over 3.
    const rows = [
      ['일자', '분류', '내용', '금액'],
      ['2026-11-01', '식대', '점심', 10_000],
      ['2026-11-02', '식대', '점심', 10_000],
      ['2026-11-03', '식대', '회식', 30_500]
    ]
    const { summary } = summarizeSettlement('a.xlsx', writeWorkbook([{ name: 's', rows }]), {
      kind: 'average',
      times: 3
    })
    expect(summary.outliers.map((o) => o.reason)).toEqual(['식대 다른 줄 평균 10,000원의 3.05배'])
    expect(timesText(9, 3)).toBe('9.0')
  })

  it('reads what a line was for from whichever description column holds it', () => {
    // A card statement: 적요 left empty, the shop under 가맹점.
    const rows = [
      ['사용일', '분류', '적요', '가맹점', '금액'],
      ['2026-11-03', '교통비', '', '카카오T', 500_000],
      ['2026-11-04', '교통비', null, '카카오T', 12_000],
      ['2026-11-05', '교통비', '출장', '코레일', 14_000]
    ]
    const { summary } = summarizeSettlement('카드.xlsx', writeWorkbook([{ name: 's', rows }]), {
      kind: 'over',
      won: 100_000
    })
    expect(summary.outliers.map((o) => o.memo)).toEqual(['카카오T'])
  })

  it('reads the line list before a newer summary sheet, and counts a summary sheet by its 건수', async () => {
    const list = [
      ['사용일', '분류', '사용처', '금액'],
      ['2026-11-02', '식대', '점심', 12_000],
      ['2026-11-03', '식대', '점심', 9_000],
      ['2026-11-04', '교통비', '택시', 20_000]
    ]
    const sheet = [
      ['분류', '건수', '금액'],
      ['식대', 2, 21_000],
      ['교통비', 1, 20_000],
      ['합계', 3, 41_000]
    ]
    const folder = await mkdtemp(join(tmpdir(), 'settlement-'))
    try {
      const rule = { kind: 'over', won: 15_000 } as const
      await writeFile(join(folder, '정산서.xlsx'), writeWorkbook([{ name: 's', rows: sheet }]))
      const alone = await summarizeSettlementFolder(folder, rule)
      expect(alone?.categories).toEqual([
        { name: '식대', count: 2, sum: 21_000 },
        { name: '교통비', count: 1, sum: 20_000 }
      ])
      expect([alone?.total, alone?.counted, alone?.outliers]).toEqual([41_000, true, []])

      const listPath = join(folder, '카드 내역.xlsx')
      await writeFile(listPath, writeWorkbook([{ name: 's', rows: list }]))
      await utimes(listPath, new Date(0), new Date(0))
      const both = await summarizeSettlementFolder(folder, rule)
      expect(both?.sourceName).toBe('카드 내역.xlsx')
      expect(both?.outliers.map((row) => row.memo)).toEqual(['택시'])
      expect(both?.check).toEqual({ sourceName: '정산서.xlsx', count: 3, total: 41_000 })
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  })
})
