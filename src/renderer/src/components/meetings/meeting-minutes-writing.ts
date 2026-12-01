import { create } from 'zustand'
import type {
  MeetingBrief,
  MeetingMinutesText,
  MeetingTurnText,
  WorkTextFailure
} from '../../../../shared/task-agent/work-text-types'
import { useInaxStore } from '@/lib/inax/inax-store'
import { INAX_STATUS_WORDS } from '../../../../shared/inax/inax-types'
import { inaxCommentBriefs } from '@/lib/inax/inax-comment-briefs'
import { meetingLinkedTask, taskFolderFiles, taskResultDocument } from './meeting-linked-task'
import { meetingPeople } from './meeting-people'
import { dateKey } from './meeting-schedule'
import type { Meeting, MeetingFollowUp, MeetingMinutes } from './meeting-types'

/** The model's reply so far for the minutes being written now, by meeting; gone when they are written. */
export const useMeetingWritingProgress = create<
  Record<string, { stage: 'discussion' | 'minutes'; raw: string }>
>(() => ({}))

const koreanDue = (day: string): string => {
  const [, month, date] = day.split('-').map(Number)
  return `${month}월 ${date}일`
}

export async function meetingBrief(meeting: Meeting): Promise<MeetingBrief> {
  const people = meetingPeople()
  const inax = useInaxStore.getState()
  // What the meeting is about: the task's body, what was said on it, and what its agent has made of it so far.
  const linkedTask = meetingLinkedTask(meeting)
  const [comments, document] = linkedTask
    ? await Promise.all([inaxCommentBriefs(linkedTask.id), taskResultDocument(linkedTask)])
    : [[], null]
  // Only an attendee's own tasks are the meeting's to know.
  const attends = (id: string | undefined): id is string =>
    id !== undefined && [meeting.hostId, ...meeting.attendeeIds].includes(id)
  const me =
    inax.connection === 'signedIn' && attends(inax.account?.membershipId)
      ? inax.account.membershipId
      : null
  // What I have open now. A task that has a folder brings what is in it: its files and how its result begins, so
  // the meeting speaks of how the task is done only as the task itself has it.
  const open = (inax.tasks ?? []).filter((task) => task.status !== 'DONE').slice(0, 60)
  const works = new Map(
    await Promise.all(
      open.map(async (task) => {
        const files = await taskFolderFiles(task.id)
        const document =
          files.length > 0 && task.id !== linkedTask?.id
            ? (await taskResultDocument(task))?.text.slice(0, 1200)
            : undefined
        return [
          task.id,
          files.length > 0 ? { files, ...(document ? { document } : {}) } : undefined
        ] as const
      })
    )
  )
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
    day: dateKey(meeting.startsAt),
    time: new Date(meeting.startsAt).toTimeString().slice(0, 5),
    ...(me && inax.tasks
      ? {
          mine: {
            personId: me,
            // What I have open now, by title only: a task's body goes along only when the meeting is linked to it.
            tasks: open.map((task) => ({
              id: task.id,
              title: task.title,
              status: INAX_STATUS_WORDS[task.status] ?? task.status,
              due: task.dueDate ? koreanDue(task.dueDate) : null,
              dueDate: task.dueDate,
              ...(task.organizationTask ? { orgTask: task.organizationTask.title } : {}),
              ...(works.get(task.id) ? { work: works.get(task.id) } : {})
            })),
            // What I finished in the last two weeks, so the meeting does not ask what is already done.
            done: inax.tasks
              .filter(
                (task) =>
                  task.status === 'DONE' &&
                  Date.parse(task.updatedAt ?? '') > meeting.startsAt - 14 * 86_400_000
              )
              .slice(0, 30)
              .map((task) => ({
                title: task.title,
                doneOn: koreanDue(dateKey(Date.parse(task.updatedAt ?? '')))
              }))
          }
        }
      : {}),
    ...(linkedTask || meeting.task
      ? {
          task: {
            title: linkedTask?.title ?? meeting.task?.title ?? '',
            body: linkedTask?.description ?? '',
            orgTask: linkedTask?.organizationTask?.title ?? meeting.task?.orgTask,
            ...(comments.length > 0 ? { comments } : {}),
            ...(document ? { document } : {})
          }
        }
      : {})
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
      declined: false,
      ...(followUp.taskId ? { inaxTaskId: followUp.taskId } : {})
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
    const brief = await meetingBrief(meeting)
    let transcript = heard
    if (!transcript) {
      const talk = await window.api.workText.write(
        { kind: 'meetingDiscussion', meeting: brief, keep: meeting.id },
        progress('discussion')
      )
      if (!talk.ok) {
        return talk
      }
      transcript = talk.value.transcript
      keepDiscussion(talk.value.transcript)
    }
    const written = await window.api.workText.write(
      { kind: 'meetingMinutes', meeting: brief, transcript: [...transcript], keep: meeting.id },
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
