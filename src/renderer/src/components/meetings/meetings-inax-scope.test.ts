import { describe, expect, it } from 'vitest'
import { MAKO } from './meeting-people'
import { botItemsFor } from './meeting-rules'
import { scopeMeetingsToInax } from './meetings-inax-scope'
import {
  isScheduledMeeting,
  scheduleMeeting,
  unreadBotItemCount,
  useMeetings
} from './meetings-store'

describe('meetings while signed in to real inAX', () => {
  it('holds no sample meeting, task or message, keeps mine, and brings the sample back on sign-out', () => {
    const mine = scheduleMeeting({
      title: 'mine',
      attendeeIds: [MAKO],
      startsAt: 1,
      endsAt: 2,
      place: '',
      originConversationId: null,
      outline: '',
      materials: [],
      sample: 'generic',
      project: 'campaign',
      startNow: false
    })
    const sampleCount = useMeetings.getState().meetings.length - 1
    expect(sampleCount).toBeGreaterThan(0)

    scopeMeetingsToInax(true)
    const real = useMeetings.getState()
    expect(real.meetings.map((m) => m.id)).toEqual([mine])
    expect(real.tasks.every((task) => isScheduledMeeting(task.meetingId))).toBe(true)
    expect(botItemsFor(MAKO, real.meetings, real.tasks)).toEqual([])
    expect(unreadBotItemCount(real)).toBe(0)

    scopeMeetingsToInax(false)
    const back = useMeetings.getState().meetings
    expect(back).toHaveLength(sampleCount + 1)
    expect(back.some((m) => m.id === mine)).toBe(true)
  })
})
