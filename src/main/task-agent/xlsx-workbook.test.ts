import { describe, expect, it } from 'vitest'
import { readWorkbook, writeWorkbook } from './xlsx-workbook'
import { summarizeSettlement } from './settlement-workbook'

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
})
