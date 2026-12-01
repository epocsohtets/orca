import { create } from 'zustand'
import type {
  MeetingBrief,
  MeetingMinutesText,
  MeetingTurnText,
  WorkTextFailure
} from '../../../../shared/task-agent/work-text-types'
import { meetingPeople } from './meeting-people'
import { dateKey } from './meeting-schedule'
import type { Meeting, MeetingFollowUp, MeetingMinutes } from './meeting-types'

/** The model's reply so far for the minutes being written now, by meeting; gone when they are written. */
export const useMeetingWritingProgress = create<
  Record<string, { stage: 'discussion' | 'minutes'; raw: string }>
>(() => ({}))

export function meetingBrief(meeting: Meeting): MeetingBrief {
  const people = meetingPeople()
  return {
    title: meeting.title,
    hostId: meeting.hostId,
    people: [meeting.hostId, ...meeting.attendeeIds].map((id) => {
      const person = people.find((entry) => entry.id === id)
      return { id, name: person?.name ?? id, role: person?.role ?? '' }
    }),
    outline: meeting.outline,
    materials: meeting.materials.map((material) =>
      material.kind === 'file' && material.path
        ? { name: material.name, path: material.path }
        : { name: material.name }
    ),
    day: dateKey(meeting.startsAt)
  }
}

/** The written minutes in the meeting's own shape: each line points at the transcript turn it rests on. */
export function meetingMinutesFromText(
  meeting: Pick<Meeting, 'id' | 'startsAt' | 'endsAt'>,
  transcript: readonly MeetingTurnText[],
  text: MeetingMinutesText
): { minutes: MeetingMinutes; followUps: MeetingFollowUp[] } {
  // The remarks were all said inside the meeting, evenly across the time it was recorded.
  const seconds = Math.max(1, (meeting.endsAt - meeting.startsAt) / 1000)
  const turnId = (turn: number): string => `t${turn}`
  return {
    minutes: {
      summary: text.summary,
      decisions: text.decisions.map((line) => ({ text: line.text, turnId: turnId(line.turn) })),
      topics: text.topics.map((topic) => ({
        title: topic.title,
        points: topic.points.map((point) => ({ text: point.text, turnId: turnId(point.turn) }))
      })),
      transcript: transcript.map((turn, index) => ({
        id: turnId(index + 1),
        at: Math.floor((index / transcript.length) * seconds),
        speakerId: turn.speakerId,
        text: turn.text
      }))
    },
    followUps: text.followUps.map((followUp, index) => ({
      id: `${meeting.id}-f${index + 1}`,
      text: followUp.title,
      turnId: turnId(followUp.turn),
      suggestedOwnerId: followUp.ownerId,
      due: followUp.due,
      taskId: null,
      declined: false
    }))
  }
}

const running = new Set<string>()

/**
 * Writes a meeting's minutes after its recording ends. shortcut: no recording is transcribed on this build, so
 * the discussion is written first by the model from the agenda and the materials; when a recording gives a
 * transcript, pass it as `heard` and the first call is skipped. A discussion already written is kept for a retry.
 */
export async function writeMeetingMinutes(
  meeting: Meeting,
  heard: readonly MeetingTurnText[] | undefined,
  keepDiscussion: (transcript: MeetingTurnText[]) => void
): Promise<
  | { ok: true; minutes: MeetingMinutes; followUps: MeetingFollowUp[] }
  | { ok: false; error: WorkTextFailure }
  | null
> {
  if (running.has(meeting.id)) {
    return null
  }
  running.add(meeting.id)
  const progress = (stage: 'discussion' | 'minutes') => (raw: string) =>
    useMeetingWritingProgress.setState({ [meeting.id]: { stage, raw } })
  try {
    const brief = meetingBrief(meeting)
    let transcript = heard
    if (!transcript) {
      const talk = await window.api.workText.write(
        { kind: 'meetingDiscussion', meeting: brief },
        progress('discussion')
      )
      if (!talk.ok) {
        return talk
      }
      transcript = talk.value.transcript
      keepDiscussion(talk.value.transcript)
    }
    const written = await window.api.workText.write(
      { kind: 'meetingMinutes', meeting: brief, transcript: [...transcript] },
      progress('minutes')
    )
    return written.ok
      ? { ok: true, ...meetingMinutesFromText(meeting, transcript, written.value) }
      : written
  } catch (error) {
    return {
      ok: false,
      error: { kind: 'failed', message: error instanceof Error ? error.message : String(error) }
    }
  } finally {
    running.delete(meeting.id)
    useMeetingWritingProgress.setState((state) => {
      const { [meeting.id]: _done, ...rest } = state
      return rest
    }, true)
  }
}
