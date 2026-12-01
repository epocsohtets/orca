import type { HomeProjectId } from '@/components/home/home-board'
import type {
  MeetingTurnText,
  WorkTextFailureKind
} from '../../../../shared/task-agent/work-text-types'

export type MeetingPerson = {
  id: string
  name: string
  role: string
  /** Their mail address, when the people list gives one. */
  email?: string
}

export type MeetingTurn = { id: string; at: number; speakerId: string; text: string }

/** A line of the minutes and the transcript turn it rests on. */
export type MeetingSourcedLine = { text: string; turnId: string }

export type MeetingFollowUp = {
  id: string
  text: string
  /** The sentence in the transcript this follow-up came from. */
  turnId: string
  /** Who the meeting named for it. Null when nobody was named: the host gives it an owner at day end. */
  suggestedOwnerId: string | null
  /** YYYY-MM-DD. */
  due: string
  /** One follow-up is one task: set once by whichever route creates it. */
  taskId: string | null
  /** The person the meeting named said "not mine" and gave it back. */
  declined: boolean
  /** The task of mine on inAX this follow-up already is: it is shown as that task and makes no new one. */
  inaxTaskId?: string
}

export type MeetingMinutes = {
  summary: [string, string]
  decisions: MeetingSourcedLine[]
  topics: { title: string; points: MeetingSourcedLine[] }[]
  transcript: MeetingTurn[]
}

export type MeetingAskAnswer = { keywords: string[]; answer: string; turnId: string }

/**
 * A file or a link the host attached. A file keeps its name, its size and where it is on this computer (the
 * meeting agent reads it there); nothing is uploaded in this build.
 */
export type MeetingMaterial =
  | { kind: 'file'; name: string; size: number; path?: string }
  | { kind: 'link'; name: string; url: string }

export type Meeting = {
  id: string
  title: string
  hostId: string
  attendeeIds: string[]
  startsAt: number
  endsAt: number
  place: string
  /** Where it was set up, if a chat: a link only, the meeting does not belong to it. */
  originConversationId: string | null
  outline: string
  materials: MeetingMaterial[]
  /** The task whose chat the meeting was made from, with its 조직과제 when it has one. */
  task?: { id: string; title: string; orgTask?: string }
  /** The project the meeting belongs to; its colour dot is the same one Home and Tasks draw. None on real inAX. */
  project?: HomeProjectId
  /** The name of the meeting's own folder, set when the folder is first made: two meetings of one title never share one. */
  folderName?: string
  recordingStartedAt: number | null
  minutes: MeetingMinutes | null
  /**
   * Set from the end of the recording until the minutes are written: the discussion once it is written (kept
   * for a retry of the minutes), and why the writing stopped, when it did.
   */
  writing?: {
    transcript?: MeetingTurnText[]
    failed?: WorkTextFailureKind
    /** The phrase of the answer that failed a check, as the model wrote it. */
    failedQuote?: string
  }
  /** When the meeting agent sent the minutes to every attendee. */
  minutesSentAt: number | null
  followUps: MeetingFollowUp[]
  /** Attendees' answers to the invitation; no entry means no answer yet. */
  responses: Record<string, 'yes' | 'no'>
  /** People outside the meeting who were given the full minutes by link. */
  shares: { personId: string; byId: string; at: number }[]
  /** People outside the meeting who asked the host for the full minutes. */
  requests: { personId: string; declined: boolean }[]
  /** Which prepared sample the simulated recording produces. */
  sample: 'promo' | 'generic'
}

export type MeetingTaskStatus = 'todo' | 'inProgress' | 'done'

/** A follow-up task. It is a task from the start, in the todo status. */
export type MeetingTask = {
  id: string
  title: string
  assigneeId: string
  status: MeetingTaskStatus
  due: string
  meetingId: string
  followUpId: string
  /**
   * 'heard': the meeting named the owner and the date, so the agent made it when the minutes went out.
   * 'assigned': the host gave it an owner. 'accepted': the owner took it back after saying "not mine".
   */
  route: 'accepted' | 'assigned' | 'heard'
  createdAt: number
  /**
   * My task on real inAX: 'pending' from the moment it is to be made there until inAX's id for it is known,
   * then that id (`existing`: a task I already had, which the follow-up is; its date and status are that task's own); 'gone' when I deleted it on inAX. Unset for a task that is not mine or was made signed out.
   */
  inax?: 'pending' | 'gone' | { id: string; existing?: true }
}

export type MeetingAsk = {
  id: string
  meetingId: string
  askerId: string
  question: string
  answer: string
  turnId: string | null
  at: number
}
