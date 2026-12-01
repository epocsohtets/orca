import type { SettlementSummary } from './task-agent-types'

/** Why a text could not be written; the surface that asked shows its own error state for it. */
export type WorkTextFailureKind = 'cliMissing' | 'notSignedIn' | 'timeout' | 'invalid' | 'failed'
export type WorkTextFailure = { kind: WorkTextFailureKind; message: string }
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
}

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
}

export type MeetingTurnText = { speakerId: string; text: string }

/** Minutes as written from a transcript; `turn` is the 1-based transcript turn a line rests on. */
export type MeetingMinutesText = {
  summary: [string, string]
  topics: { title: string; points: { text: string; turn: number }[] }[]
  decisions: { text: string; turn: number }[]
  followUps: { title: string; ownerId: string | null; due: string; turn: number }[]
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
  | { kind: 'settlementNote'; title: string; summary: SettlementSummary }
  | { kind: 'meetingDiscussion'; meeting: MeetingBrief }
  | { kind: 'meetingMinutes'; meeting: MeetingBrief; transcript: MeetingTurnText[] }
  | { kind: 'meetingReport'; title: string; minutesMarkdown: string }

export type WorkTextValue = {
  taskPlan: TaskAgentPlan
  taskDocument: TaskAgentDocument
  taskRevision: TaskAgentDocument
  settlementNote: { text: string }
  meetingDiscussion: { transcript: MeetingTurnText[] }
  meetingMinutes: MeetingMinutesText
  meetingReport: { document: string }
}
