import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { loadInaxTasks, useInaxStore } from '@/lib/inax/inax-store'
import type { InaxTask } from '../../../../shared/inax/inax-types'
import type { Meeting, MeetingTask } from './meeting-types'

// Follow-ups already sent to inAX this session, so giving one back and taking it again makes no second task.
const sent = new Set<string>()

/**
 * Signed in to real inAX, a follow-up that is mine becomes my task there (owner decision 2026-11-29: only mine; the
 * others stay in the meeting).
 */
export async function createMyInaxTask(
  task: MeetingTask,
  meetingTitle: string,
  /** Keeps what inAX answered on the task: its id there, or that it is gone. */
  made: (inax: NonNullable<MeetingTask['inax']>) => void
): Promise<void> {
  const key = `${task.meetingId}:${task.followUpId}`
  if (useInaxStore.getState().connection !== 'signedIn' || sent.has(key)) {
    return
  }
  sent.add(key)
  const result = await window.api.inax.createTask({
    // One follow-up is one inAX task: main keeps the id under this key, across a crash too.
    onceFor: key,
    title: task.title,
    dueDate: task.due,
    description: translate(
      'meetings.inaxTask.description',
      'A follow-up of the meeting “{{title}}”.',
      { title: meetingTitle }
    )
  })
  if (!result.ok) {
    sent.delete(key)
    toast.error(result.error.message)
    return
  }
  made(result.value ? { id: result.value.id } : 'gone')
  await loadInaxTasks()
}

/** A follow-up that is a task I already have on inAX, as that task: its id there and the status it has now. */
export function asMyInaxTask(task: MeetingTask, inaxTaskId: string): MeetingTask {
  const known = useInaxStore.getState().tasks?.find((entry) => entry.id === inaxTaskId)
  return {
    ...task,
    inax: { id: inaxTaskId, existing: true },
    title: known?.title ?? task.title,
    status:
      known?.status === 'DONE' ? 'done' : known?.status === 'IN_PROGRESS' ? 'inProgress' : 'todo'
  }
}

/**
 * The task on inAX a follow-up already was, as inAX has it now: its date and status are shown as that task's own,
 * wherever the follow-up shows (the minutes' table, the report). Null for any other task.
 */
export function existingInaxTask(
  task: MeetingTask | undefined,
  inaxTasks: readonly InaxTask[] | null
): InaxTask | null {
  const id = typeof task?.inax === 'object' && task.inax.existing ? task.inax.id : null
  return (id && inaxTasks?.find((entry) => entry.id === id)) || null
}

/** When an ask of the meeting agent is answered: the sample's fall after its minutes; signed in, it is now. */
export function meetingAskTime(meeting: Meeting, earlierAsks: number): number {
  return useInaxStore.getState().connection === 'signedIn'
    ? Date.now()
    : (meeting.minutesSentAt ?? meeting.endsAt) + (30 + earlierAsks * 2) * 60_000
}
