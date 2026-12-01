import { describe, expect, it } from 'vitest'
import { mailDeadline } from './dropped-mail'

const SENT = new Date(2026, 11, 1, 9, 12)

describe('the deadline a mail states', () => {
  it('is the date written next to 까지, 마감 or 기한, in the year it falls in', () => {
    expect(mailDeadline('11월 지출내역을 정리해서 12/2 17:00까지 보내 주세요.', SENT)).toBe(
      '2026-12-02'
    )
    expect(mailDeadline('12월 2일(수) 17:00까지 재무팀으로 보내 주세요.', SENT)).toBe('2026-12-02')
    expect(mailDeadline('제출 마감: 2026-12-04', SENT)).toBe('2026-12-04')
    // A day already past when the mail was sent is next year's.
    expect(mailDeadline('1월 15일까지 회신 부탁드립니다.', SENT)).toBe('2027-01-15')
  })

  it('is none when the mail only mentions dates', () => {
    expect(
      mailDeadline('12월 2일 회의에서 말씀드린 건입니다. 11/30 자료를 첨부합니다.', SENT)
    ).toBeNull()
    expect(mailDeadline('17:00까지 자리에 있습니다.', SENT)).toBeNull()
  })
})
