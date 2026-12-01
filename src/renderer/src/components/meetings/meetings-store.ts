import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { homeSampleMoment } from '@/components/home/home-day'
import { useInaxStore } from '@/lib/inax/inax-store'
import { asMyInaxTask, createMyInaxTask, meetingAskTime } from './meeting-inax-signed-in'
import { MEETING_PEOPLE, MAKO } from './meeting-people'
import { answerQuestion, botItemsFor, nextInaxTaskId } from './meeting-rules'
import { askAnswersFor, seedMeetings } from './meeting-sample-seed'
import { scenarioDay } from './meeting-schedule'
import type {
  Meeting,
  MeetingAsk,
  MeetingMaterial,
  MeetingTask,
  MeetingTaskStatus
} from './meeting-types'

const MINUTE = 60_000

export type MinutesDepth = 'brief' | 'summary' | 'full' | 'ask'

export type MeetingDraft = Pick<
  Meeting,
  | 'title'
  | 'attendeeIds'
  | 'startsAt'
  | 'endsAt'
  | 'place'
  | 'outline'
  | 'materials'
  | 'sample'
  | 'project'
>

export type MeetingComposing = {
  conversationId: string | null
  startNow?: boolean
  /** What the meeting agent read from the chat; the form opens with it filled in. */
  draft?: MeetingDraft
  /** The chat line the draft came from, marked as handled once the meeting exists. */
  whisperMessageId?: string
  /** The task whose chat the meeting was made from: the meeting starts with its title and stays linked to it. */
  task?: Meeting['task']
}

export type MeetingsState = {
  /** The scenario's "today": sample times are relative to it, not to the wall clock. */
  day: number
  /** Whose eyes the app is seen through. */
  viewerId: string
  meetings: Meeting[]
  tasks: MeetingTask[]
  asks: MeetingAsk[]
  /** `${viewerId}:${key}` of bot messages read and notices closed. */
  seen: string[]
  selectedId: string | null
  /** Set while the schedule form is open; the chat it was opened from, if any. */
  composing: MeetingComposing | null
  /** `${viewerId}:${conversationId}` of chats where the person told the meeting agent "no thanks". */
  whisperDismissed: string[]
  /** `${conversationId}:${messageId}` of chat lines that already became a meeting. */
  whisperHandled: string[]
  depth: MinutesDepth
  /** The transcript turn to show and mark; `nonce` re-triggers the same turn. */
  focus: { meetingId: string; turnId: string; nonce: number } | null
  /** Counts what happened after a meeting, so later messages sort after earlier ones. */
  tick: number
  /** When this state was last copied to disk (meetings-durable-copy); a start-over is newer than any copy. */
  copyAt: number
}

/** The sample as it first was, today. */
export function initialState(): MeetingsState {
  const day = scenarioDay(Date.now())
  return {
    day,
    viewerId: MAKO,
    ...seedMeetings(day),
    asks: [],
    // Last week's minutes were read long ago; only what happens from here on arrives as new.
    seen: MEETING_PEOPLE.flatMap(({ id }) => [
      `${id}:minutes:newsletter-review`,
      `${id}:assigned:INAX-130`
    ]),
    selectedId: null,
    composing: null,
    whisperDismissed: [],
    whisperHandled: [],
    depth: 'brief',
    focus: null,
    tick: 0,
    copyAt: Date.now()
  }
}

// Mock state kept in localStorage so the path survives a reload; replace with real stores when meetings are real.
export const useMeetings = create<MeetingsState>()(
  persist(initialState, {
    name: 'orca.poc.meetings.v2',
    version: 6,
    // The sample's shape changed; an older saved sample starts over.
    migrate: () => initialState(),
    partialize: ({ focus: _focus, composing: _composing, ...kept }) => kept
  })
)

const set = useMeetings.setState
const get = useMeetings.getState

// The sample is written for one working day; on another day it starts over from that day. Signed in to inAX the
// day is today's, a weekend too.
if (![scenarioDay(Date.now()), new Date().setHours(0, 0, 0, 0)].includes(get().day)) {
  set(initialState())
}

/** One clock for Home and Meetings: the real moment as the sample day shows it; signed in to inAX, the real one. */
export const scenarioMoment = (real: number): number =>
  useInaxStore.getState().connection === 'signedIn' ? real : homeSampleMoment(real)
export const scenarioNow = (): number => scenarioMoment(Date.now())

export function patchMeeting(id: string, patch: (meeting: Meeting) => Partial<Meeting>): void {
  set((state) => ({
    meetings: state.meetings.map((m) => (m.id === id ? { ...m, ...patch(m) } : m))
  }))
}

export function resetMeetingsSample(): void {
  set({ ...initialState(), viewerId: get().viewerId })
}

export function setViewer(viewerId: string): void {
  // Another person starts from their own first view, not from where the last one was reading.
  set({
    viewerId,
    selectedId: null,
    composing: null,
    focus: null,
    depth: 'brief'
  })
}

export function markSeen(keys: string[]): void {
  const { viewerId, seen } = get()
  const added = keys.map((key) => `${viewerId}:${key}`).filter((key) => !seen.includes(key))
  if (added.length > 0) {
    set({ seen: [...seen, ...added] })
  }
}

export const isSeen = (state: Pick<MeetingsState, 'seen' | 'viewerId'>, key: string): boolean =>
  state.seen.includes(`${state.viewerId}:${key}`)

export function unreadBotItemCount(state: MeetingsState): number {
  return botItemsFor(state.viewerId, state.meetings, state.tasks).filter(
    (item) => !isSeen(state, item.key)
  ).length
}

export type ScheduleInput = MeetingDraft & {
  task?: Meeting['task']
  originConversationId: string | null
  startNow: boolean
  whisperMessageId?: string
}

/** A meeting someone scheduled in the app, not one of the seeded sample. */
export const isScheduledMeeting = (id: string): boolean => id.startsWith('meeting-')

export function scheduleMeeting({ startNow, whisperMessageId, ...input }: ScheduleInput): string {
  const { viewerId, meetings, whisperHandled } = get()
  const id = `meeting-${meetings.length + 1}-${input.startsAt}`
  set({
    meetings: [
      ...meetings,
      {
        ...input,
        id,
        hostId: viewerId,
        recordingStartedAt: startNow ? Date.now() : null,
        minutes: null,
        minutesSentAt: null,
        followUps: [],
        responses: {},
        shares: [],
        requests: []
      }
    ],
    selectedId: id,
    composing: null,
    whisperHandled:
      whisperMessageId && input.originConversationId
        ? [...whisperHandled, `${input.originConversationId}:${whisperMessageId}`]
        : whisperHandled
  })
  return id
}

/** "No thanks" to the meeting agent: it does not ask about this chat again. */
export function dismissWhisper(conversationId: string): void {
  const { viewerId, whisperDismissed } = get()
  set({ whisperDismissed: [...whisperDismissed, `${viewerId}:${conversationId}`] })
}

export function saveOutline(id: string, outline: string, materials: MeetingMaterial[]): void {
  patchMeeting(id, () => ({ outline, materials }))
}

export function startRecording(id: string): void {
  patchMeeting(id, () => ({ recordingStartedAt: Date.now() }))
}

/** Makes my task on inAX and keeps inAX's id on it; asked again for a task that has one, nothing happens. */
export function finishMyInaxTask(task: MeetingTask, meetingTitle: string): void {
  void createMyInaxTask(task, meetingTitle, (inax) =>
    set((state) => ({
      tasks: state.tasks.map((entry) => (entry.id === task.id ? { ...entry, inax } : entry))
    }))
  )
}

export function createTasks(
  meetingId: string,
  rows: { followUpId: string; assigneeId: string }[],
  route: MeetingTask['route']
): void {
  set((state) => {
    const meeting = state.meetings.find((m) => m.id === meetingId)
    if (!meeting) {
      return state
    }
    const used = state.tasks.map((task) => task.id)
    const created: MeetingTask[] = []
    for (const row of rows) {
      const followUp = meeting.followUps.find((f) => f.id === row.followUpId)
      // One follow-up is one task: a second route never makes another.
      if (!followUp || followUp.taskId) {
        continue
      }
      const id = nextInaxTaskId([...used, ...created.map((task) => task.id)])
      created.push({
        id,
        title: followUp.text,
        assigneeId: row.assigneeId,
        status: 'todo',
        due: followUp.due,
        meetingId,
        followUpId: followUp.id,
        route,
        createdAt:
          (meeting.minutesSentAt ?? meeting.endsAt) + (state.tick + created.length + 1) * MINUTE
      })
    }
    // Signed in, a task of mine is to be on inAX: marked before the create, so a start after a crash finishes it.
    const signedIn = useInaxStore.getState().connection === 'signedIn'
    const marked = created.map((task): MeetingTask => {
      const known = meeting.followUps.find((f) => f.id === task.followUpId)?.inaxTaskId
      if (!signedIn || task.assigneeId !== state.viewerId) {
        return task
      }
      return known ? asMyInaxTask(task, known) : { ...task, inax: 'pending' }
    })
    // A follow-up that is a task I already have makes none.
    marked.forEach((task) => task.inax === 'pending' && finishMyInaxTask(task, meeting.title))
    return {
      tick: state.tick + created.length,
      tasks: [...state.tasks, ...marked],
      meetings: state.meetings.map((m) =>
        m.id === meetingId
          ? {
              ...m,
              followUps: m.followUps.map((f) => {
                const task = created.find((entry) => entry.followUpId === f.id)
                return task ? { ...f, taskId: task.id, declined: false } : f
              })
            }
          : m
      )
    }
  })
}

/** The person takes back what they had said was not theirs. */
export function acceptFollowUp(meetingId: string, followUpId: string): void {
  createTasks(meetingId, [{ followUpId, assigneeId: get().viewerId }], 'accepted')
}

/** The host gives owners to follow-ups nobody has. */
export function assignFollowUps(
  meetingId: string,
  rows: { followUpId: string; assigneeId: string }[]
): void {
  createTasks(meetingId, rows, 'assigned')
}

/**
 * Undo for a task the agent made: the follow-up is open again. `notMine` is the owner's own answer, kept so the
 * host sees who gave it back; the host's undo leaves it without an owner.
 */
export function takeBackTask(taskId: string, notMine: boolean): void {
  set((state) => ({
    tasks: state.tasks.filter((task) => task.id !== taskId),
    meetings: state.meetings.map((m) => ({
      ...m,
      followUps: m.followUps.map((f) =>
        f.taskId === taskId
          ? {
              ...f,
              taskId: null,
              declined: notMine,
              suggestedOwnerId: notMine ? f.suggestedOwnerId : null
            }
          : f
      )
    }))
  }))
}

export function setTaskStatus(taskId: string, status: MeetingTaskStatus): void {
  set((state) => ({
    tasks: state.tasks.map((task) => (task.id === taskId ? { ...task, status } : task))
  }))
}

/** Asks the meeting agent. Answers are prepared per sample; `fallback` is used when none fits. */
export function askMeetingBot(
  meetingId: string,
  question: string,
  fallback: string,
  /** An answer already made (the report the agent wrote): no prepared answer is looked up. */
  given?: string
): void {
  set((state) => {
    const meeting = state.meetings.find((m) => m.id === meetingId)
    if (!meeting) {
      return state
    }
    const found = given === undefined ? answerQuestion(askAnswersFor(meeting), question) : null
    return {
      asks: [
        ...state.asks,
        {
          id: `ask-${state.asks.length + 1}`,
          meetingId,
          askerId: state.viewerId,
          question,
          answer: given ?? found?.answer ?? fallback,
          turnId: found?.turnId ?? null,
          at: meetingAskTime(meeting, state.asks.length)
        }
      ]
    }
  })
}

/** Answers an invitation; the host sees it on the meeting. */
export function respondToInvitation(meetingId: string, answer: 'yes' | 'no'): void {
  const { viewerId } = get()
  patchMeeting(meetingId, (m) => ({ responses: { ...m.responses, [viewerId]: answer } }))
}

// Loaded with the store, after it: what a crash took from this window's storage comes back from the disk copy.
void import('./meetings-durable-copy')
