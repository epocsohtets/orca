import type { SettlementSummary } from './task-agent-types'

/** Why a text could not be written; the surface that asked shows its own error state for it. */
export type WorkTextFailureKind = 'cliMissing' | 'notSignedIn' | 'timeout' | 'invalid' | 'failed'
/** `quote`: for an answer that failed a check, the phrase at fault as the model wrote it. */
export type WorkTextFailure = { kind: WorkTextFailureKind; message: string; quote?: string }
export type WorkTextUsage = {
  model: string
  ms: number
  inputTokens: number
  outputTokens: number
  /** Calls made: 2 when the first answer was not valid and was asked again. */
  calls: number
}
export type WorkTextResult<T> =
  | { ok: true; value: T; usage: WorkTextUsage }
  | { ok: false; error: WorkTextFailure }

/** A task as its agent reads it: what inAX holds, the folder it works in, and the conversation so far. */
export type TaskAgentBrief = {
  title: string
  /** `descriptionMarkdown` as inAX renders it back. */
  body: string
  status: string
  due: string | null
  folder: string | null
  chat: { by: 'me' | 'agent'; text: string }[]
  /** The task's comments on inAX, oldest first: what was already said and decided about it. */
  comments?: TaskCommentBrief[]
}

/** One inAX comment: who wrote it, the day (as people write it), and its words. */
export type TaskCommentBrief = { author: string; on: string; text: string }

export type TaskAgentPlan = {
  steps: string[]
  question: string
  choices: { label: string; recommended: boolean }[]
}

/** The result document's content and the one chat line that names its file. */
export type TaskAgentDocument = { document: string; message: string }

export type MeetingPersonBrief = { id: string; name: string; role: string }

export type MeetingBrief = {
  title: string
  hostId: string
  people: MeetingPersonBrief[]
  /** 사전 개요, as the host wrote it. */
  outline: string
  /** `path` when the file is on this computer: its content is read; a link or a pathless file is a name only. */
  materials: { name: string; path?: string }[]
  /** YYYY-MM-DD the meeting was held: follow-up dates are on or after it. */
  day: string
  /** HH:MM it began: nothing is planned for an hour of that day already past. */
  time?: string
  /** The task the meeting was made from, with its body and its 조직과제 when it has them. */
  task?: {
    title: string
    body: string
    orgTask?: string
    comments?: TaskCommentBrief[]
    /** The task's latest result document, as its agent last wrote or revised it. */
    document?: { name: string; text: string }
  }
  /**
   * The signed-in attendee and the tasks they have open on inAX (no bodies): the meeting must not contradict
   * them, and a follow-up that is one of them is that task, not a new one.
   */
  mine?: {
    personId: string
    /** `dueDate`: the task's own date (YYYY-MM-DD), which a follow-up that is this task shows. */
    tasks: {
      id: string
      title: string
      status: string
      due: string | null
      dueDate?: string | null
      orgTask?: string
      /** What the task's folder holds: its file names and the first lines of its result document. */
      work?: { files: string[]; document?: string }
    }[]
    /** What they finished in the last 14 days: title and the day it was done, as people write it. */
    done?: { title: string; doneOn: string }[]
  }
}

export type MeetingTurnText = { speakerId: string; text: string }

/** Minutes as written from a transcript; `turn` is the 1-based transcript turn a line rests on. */
export type MeetingMinutesText = {
  summary: [string, string]
  topics: { title: string; points: { text: string; turn: number }[] }[]
  decisions: { text: string; turn: number }[]
  /** `taskId`: the open task of mine this follow-up already is; such a follow-up makes no new task. */
  followUps: {
    title: string
    ownerId: string | null
    due: string
    turn: number
    taskId: string | null
  }[]
}

export type WorkTextRequest =
  | { kind: 'taskPlan'; brief: TaskAgentBrief; fileName: string }
  | {
      kind: 'taskDocument'
      brief: TaskAgentBrief
      plan: TaskAgentPlan
      answer: string
      fileName: string
    }
  | {
      kind: 'taskRevision'
      brief: TaskAgentBrief
      fileName: string
      document: string
      line: string
    }
  // `folder`: the task's folder; a mail kept there is the request the explanation answers.
  | {
      kind: 'settlementNote'
      title: string
      summary: SettlementSummary
      folder?: string
      comments?: TaskCommentBrief[]
    }
  // `keep`: the meeting's id. Its discussion and its minutes are written once and kept under it.
  | { kind: 'meetingDiscussion'; meeting: MeetingBrief; keep?: string }
  | { kind: 'meetingMinutes'; meeting: MeetingBrief; transcript: MeetingTurnText[]; keep?: string }
  // `taskFiles`: the files in the folders of the tasks the meeting touched, by task title.
  | {
      kind: 'meetingReport'
      title: string
      minutesMarkdown: string
      taskFiles?: { task: string; files: string[] }[]
    }

export type WorkTextValue = {
  taskPlan: TaskAgentPlan
  taskDocument: TaskAgentDocument
  taskRevision: TaskAgentDocument
  settlementNote: { text: string }
  meetingDiscussion: { transcript: MeetingTurnText[] }
  meetingMinutes: MeetingMinutesText
  meetingReport: { document: string }
}
