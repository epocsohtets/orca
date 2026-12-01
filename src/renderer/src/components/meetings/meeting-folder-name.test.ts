import { describe, expect, it } from 'vitest'
import { meetingFolderName } from './meeting-folder-name'

const at = new Date(2026, 11, 1, 14, 0).getTime()

describe('meetingFolderName', () => {
  it('is the title for the first meeting of that title', () => {
    expect(meetingFolderName('주간 업무 점검', at, new Set(['다른 회의']))).toBe('주간 업무 점검')
  })
  it('carries the day when another meeting holds the title', () => {
    expect(meetingFolderName('주간 업무 점검', at, new Set(['주간 업무 점검']))).toBe(
      '주간 업무 점검 12월 1일'
    )
  })
  it('is numbered for a third meeting of the title on one day', () => {
    expect(
      meetingFolderName(
        '주간 업무 점검',
        at,
        new Set(['주간 업무 점검', '주간 업무 점검 12월 1일'])
      )
    ).toBe('주간 업무 점검 12월 1일 (2)')
  })
})
