import { describe, expect, it } from 'vitest'
import type { MeetingBrief, MeetingMinutesText } from '../../shared/task-agent/work-text-types'
import { checkMeetingMinutes } from './meeting-minutes-text'
import { withEveryWeekday } from './work-text-figures'

const LONG = '11월 경비 정산 자료 제출 안내 (12/2 17:00 마감)'
const meeting: MeetingBrief = {
  title: '주간 업무 점검',
  hostId: 'me',
  people: [{ id: 'me', name: '마코', role: '기획' }],
  outline: '',
  materials: [],
  day: '2026-12-01',
  mine: {
    personId: 'me',
    tasks: [{ id: 't-9', title: LONG, status: '할 일', due: null, dueDate: '2026-12-02' }]
  }
}
const minutes = (title: string, taskId: string | null): MeetingMinutesText => ({
  summary: ['경비 정산 일정을 봤습니다.', '안내를 내일 보내기로 했습니다.'],
  topics: [{ title: '경비 정산', points: [{ text: '12월 10일에 초안을 봅니다.', turn: 1 }] }],
  decisions: [{ text: '안내는 12월 2일(수)에 보냅니다.', turn: 2 }],
  followUps: [{ title, ownerId: 'me', due: '2026-12-02', turn: 3, taskId }]
})

describe('minutes of a meeting that knows my tasks', () => {
  it('does not judge the title of a follow-up that is a task I already have', () => {
    const checked = checkMeetingMinutes(meeting, 4)(minutes(LONG, 't-9'))
    expect(checked).toHaveProperty('value.followUps.0.taskId', 't-9')
    // A new title of that length is still asked for again.
    expect(checkMeetingMinutes(meeting, 4)(minutes(`${LONG} 다시`, null))).toHaveProperty('problem')
  })

  it('says every date with its weekday', () => {
    const checked = checkMeetingMinutes(meeting, 4)(minutes(LONG, 't-9'))
    expect(checked).toHaveProperty('value.topics.0.points.0.text', '12월 10일(목)에 초안을 봅니다.')
    expect(
      withEveryWeekday('목요일 12월 3일과 12월 4일 금요일, 12월 7일(월), 1월 4일', '2026-12-01')
    ).toBe('목요일 12월 3일과 12월 4일 금요일, 12월 7일(월), 1월 4일(월)')
  })
})
