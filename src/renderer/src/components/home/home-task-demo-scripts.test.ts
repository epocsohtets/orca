import { describe, expect, it } from 'vitest'
import { settlementResult } from './home-task-demo-scripts'

const work = {
  file: '/f/내역 정리.xlsx',
  settlement: {
    sourceName: '내역.xlsx',
    resultName: '내역 정리.xlsx',
    resultPath: '/f/내역 정리.xlsx',
    rowCount: 3,
    total: 41_000,
    categories: [
      { name: '식대', count: 2, sum: 21_000 },
      { name: '교통비', count: 1, sum: 20_000 }
    ],
    outliers: [
      {
        line: 4,
        date: '11월 4일',
        category: '교통비',
        memo: '택시',
        amount: 20_000,
        reason: '사유'
      }
    ],
    ruleText: '기준',
    check: { sourceName: '정산서.xlsx', count: 3, total: 41_000 }
  }
}

describe('the settlement result in the task chat', () => {
  it('answers a line that asks for one part with that part only', () => {
    expect(settlementResult(work, '분류별 합계만 다시 보여줘').draft).toBe(
      '분류별 합계:\n- 식대 2건 21,000원\n- 교통비 1건 20,000원'
    )
    expect(settlementResult(work, '이상값만').draft).toBe(
      '이상값 1줄(기준):\n- 11월 4일 교통비 「택시」 20,000원: 사유'
    )
    expect(settlementResult(work, '요약 다시').draft).toBe(
      '[내역.xlsx](</f/내역.xlsx>)의 3줄을 읽었습니다. 합계는 41,000원입니다. [정산서.xlsx](</f/정산서.xlsx>)의 3건, 41,000원과 같습니다.'
    )
    const whole = settlementResult(work, '파일 바꿨어, 다시 정리해 줘').draft
    expect(whole).toContain('**내역 정리**')
    expect(whole).toContain('분류별 합계:')
    expect(whole).toContain('이상값 1줄')
  })
})
