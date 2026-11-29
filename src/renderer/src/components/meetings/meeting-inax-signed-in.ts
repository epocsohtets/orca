import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { loadInaxTasks, useInaxStore } from '@/lib/inax/inax-store'
import type { Meeting, MeetingFollowUp, MeetingTask } from './meeting-types'

// Follow-ups already sent to inAX this session, so giving one back and taking it again makes no second task.
const sent = new Set<string>()

/**
 * Signed in to real inAX, a follow-up that is mine becomes my task there (owner decision 2026-11-29: only mine; the
 * others stay in the meeting). Titled 「[시험] 」 for the demo.
 */
export async function createMyInaxTask(task: MeetingTask, meetingTitle: string): Promise<void> {
  const key = `${task.meetingId}:${task.followUpId}`
  if (useInaxStore.getState().connection !== 'signedIn' || sent.has(key)) {
    return
  }
  sent.add(key)
  const result = await window.api.inax.createTask({
    title: inaxDemoTitle(task.title),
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
  await loadInaxTasks()
}

/** A title as it goes to real inAX in the demo: 「[시험] 」 once. */
function inaxDemoTitle(title: string): string {
  return title.startsWith('[시험] ') ? title : `[시험] ${title}`
}

/** Signed in, my follow-ups become inAX tasks titled 「[시험] 」: the minutes name those the same way. */
export function withInaxDemoTitles(
  followUps: MeetingFollowUp[],
  viewerId: string
): MeetingFollowUp[] {
  return useInaxStore.getState().connection === 'signedIn'
    ? followUps.map((f) =>
        f.suggestedOwnerId === viewerId ? { ...f, text: inaxDemoTitle(f.text) } : f
      )
    : followUps
}

/** When an ask of the meeting agent is answered: the sample's fall after its minutes; signed in, it is now. */
export function meetingAskTime(meeting: Meeting, earlierAsks: number): number {
  return useInaxStore.getState().connection === 'signedIn'
    ? Date.now()
    : (meeting.minutesSentAt ?? meeting.endsAt) + (30 + earlierAsks * 2) * 60_000
}
