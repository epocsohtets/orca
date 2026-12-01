import { useInaxStore } from '@/lib/inax/inax-store'
import { promoSampleResult } from './meeting-sample-seed'
import { writeMeetingMinutes } from './meeting-minutes-writing'
import type { MeetingMinutes } from './meeting-types'
import {
  createTasks,
  finishMyInaxTask,
  patchMeeting,
  scenarioMoment,
  scenarioNow,
  useMeetings
} from './meetings-store'

const MINUTE = 60_000

/** The promo sample's prepared remarks were all said inside the meeting: a short recording holds them closer. */
function fitTranscript(minutes: MeetingMinutes, seconds: number): MeetingMinutes {
  const fit = Math.min(1, seconds / (Math.max(...minutes.transcript.map((turn) => turn.at)) + 5))
  return {
    ...minutes,
    transcript: minutes.transcript.map((turn) => ({ ...turn, at: Math.round(turn.at * fit) }))
  }
}

/** Ends the recording: the meeting is over from now, and its minutes are written. True once they are. */
export function stopRecording(id: string): Promise<boolean> {
  patchMeeting(id, (m) => {
    // The meeting was held while it was recorded: it ends now, whatever was planned, and it began no later than
    // the recording did. The calendar then shows it as over, not as going on.
    const startsAt = Math.min(m.startsAt, scenarioMoment(m.recordingStartedAt ?? Date.now()))
    const endsAt = Math.max(startsAt + MINUTE, scenarioNow())
    return { recordingStartedAt: null, startsAt, endsAt, writing: {} }
  })
  return writeMinutes(id)
}

/**
 * Writes the minutes of a meeting whose recording has ended, and sends them to every attendee; again after a
 * failure, from the discussion already written. True once the meeting has its minutes.
 */
export async function writeMinutes(id: string): Promise<boolean> {
  const meeting = useMeetings.getState().meetings.find((m) => m.id === id)
  if (!meeting?.writing || meeting.minutes) {
    return false
  }
  patchMeeting(id, (m) => ({ writing: { transcript: m.writing?.transcript } }))
  const result =
    meeting.sample === 'promo'
      ? { ok: true as const, ...promoSampleResult(meeting) }
      : await writeMeetingMinutes(meeting, meeting.writing.transcript, (transcript) =>
          patchMeeting(id, () => ({ writing: { transcript } }))
        )
  // Null: the same minutes are already being written by an earlier call.
  if (!result) {
    return false
  }
  if (!result.ok) {
    const failed = result.error.kind
    console.warn(`[meetings] minutes were not written: ${failed}: ${result.error.message}`)
    patchMeeting(id, (m) => ({
      writing: { ...m.writing, failed, failedQuote: result.error.quote }
    }))
    return false
  }
  patchMeeting(id, (m) => ({
    minutes:
      m.sample === 'promo'
        ? fitTranscript(result.minutes, (m.endsAt - m.startsAt) / 1000)
        : result.minutes,
    followUps: result.followUps,
    minutesSentAt: m.endsAt,
    writing: undefined
  }))
  useMeetings.setState({ depth: 'brief' })
  // What the meeting settled is work from this moment: nobody is asked to confirm it.
  const heard = useMeetings.getState().meetings.find((m) => m.id === id)?.followUps ?? []
  createTasks(
    id,
    heard.flatMap((f) =>
      f.suggestedOwnerId ? [{ followUpId: f.id, assigneeId: f.suggestedOwnerId }] : []
    ),
    'heard'
  )
  return true
}

/**
 * Signed in, every task of mine still 'pending' is asked for once more: the app ended between marking it and
 * inAX's answer. Main makes it only when it was never made.
 */
export function finishPendingInaxTasks(): void {
  const { tasks, meetings } = useMeetings.getState()
  for (const task of tasks) {
    const meeting = meetings.find((m) => m.id === task.meetingId)
    if (task.inax === 'pending' && meeting) {
      finishMyInaxTask(task, meeting.title)
    }
  }
}

if (typeof window !== 'undefined' && window.api?.inax) {
  useInaxStore.subscribe((state, before) => {
    if (state.connection === 'signedIn' && before.connection !== 'signedIn') {
      finishPendingInaxTasks()
    }
  })
}
