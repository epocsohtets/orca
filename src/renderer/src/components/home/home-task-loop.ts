import type { SettlementSummary } from '../../../../shared/task-agent/task-agent-types'
import type {
  TaskAgentPlan,
  WorkTextFailureKind
} from '../../../../shared/task-agent/work-text-types'

/** A task's status: the board's column, and what inAX holds. */
export type InaxStatus = 'todo' | 'inProgress' | 'review' | 'done'
export const INAX_STATUSES: readonly InaxStatus[] = ['todo', 'inProgress', 'review', 'done']

/** What an agent would put on inAX. Nothing of it is on the task until I save its day-end card. */
export type HomeProposal = { status: InaxStatus; note: string }

export type HomeTaskNote = {
  id: string
  at: number
  text: string
  status: InaxStatus
  /** Who wrote it and who let it through: the agent's words as I confirmed them, or my own. */
  by: 'agentConfirmed' | 'me' | 'person'
  /** Who wrote it, for a comment someone else left on inAX. */
  author?: string
  /** False for a note saved without a status change. */
  statusChanged?: boolean
}

/** What inAX holds for a task beyond the sample: a status I set by hand, and what I saved at day end. */
export type HomeTaskRecord = {
  status?: InaxStatus
  /** When the status last went to inAX. */
  statusAt?: number
  notes: HomeTaskNote[]
}

/**
 * What the agent made on the task's folder for a demo task: the file it wrote, or why it could not; `text`, the
 * step's words as they were written when it ran, which the chat shows unchanged by any later build; `at`, when
 * it was done.
 */
export type HomeLoopWork = (
  | { file: string | null; settlement?: SettlementSummary | null }
  | { error: string }
) & { text?: string; at?: number }

/** The step a live loop is on: its plan, its result, or its answer to a line I wrote (that line's time). */
export type HomeLoopStep = 'plan' | 'result' | number

/** One task's conversation with its agent, as far as I have taken it. */
export type HomeTaskLoop = {
  startedAt: number
  /** The folder made for the task when it started. */
  folder?: string
  /** The Orca workspace that holds the task's conversation, opened on that folder. */
  workspaceId?: string
  /** My answer to the agent's one question: a choice, or my own words. */
  answer?: { choiceId: string | null; text?: string; at: number }
  /** Set when I saved the day-end card that held the agent's closing proposal. */
  final?: { at: number }
  /** What I typed in the conversation; `work`, what a demo agent made of a line after its result. */
  said: { at: number; text: string; work?: HomeLoopWork }[]
  /** Opened by a line I wrote on a task I had not handed over: no plan, no question, no draft. */
  chatOnly?: true
  /** Started on a real inAX task: its status stays as inAX has it until I confirm the day end. */
  keepStatus?: true
  /** Set once the agent's work on a demo task's folder is done (home-task-demo-work). */
  work?: HomeLoopWork
  /** Its words are written by the model when each step is reached, not said from a script at set times. */
  live?: true
  /** The task's title as I handed it over, for a task inAX does not hold. */
  title?: string
  /** A live loop's plan and its one question, once written. */
  plan?: TaskAgentPlan & { at: number }
  /** The step that could not be written; nothing stands in its place until I try again. */
  /** `quote`: the phrase of the answer that failed a check, as the model wrote it. */
  failed?: { step: HomeLoopStep; kind: WorkTextFailureKind; quote?: string }
}

/** Sample tasks whose agent speaks from a script written for them (home-task-loop-script); every other task is live. */
export const HOME_SAMPLE_SCRIPT_TASK_IDS: readonly string[] = [
  'report',
  'review',
  'INAX-132',
  'INAX-133',
  'newsletter-review-f1',
  'newsletter-review-f2',
  'newsletter-review-f3'
]

/**
 * Where a conversation stands. Only `question` waits on me, and it asks for information, never for
 * permission; `result` is a finished draft whose proposal waits, unannounced, for the day-end cards.
 */
export type HomeLoopPhase = 'working' | 'question' | 'result' | 'confirmed'

// shortcut: the scripted agent "works" for seconds, not minutes, so the loop can be walked in one sitting; a
// real agent reports its own progress.
export const HOME_LOOP_FIRST_WORK_MS = 25_000
export const HOME_LOOP_SECOND_WORK_MS = 20_000
/** How long the agent works on a line I wrote after its result before its next step shows. */
export const HOME_LOOP_FOLLOW_UP_MS = 2_500

/** Handed over by the line I wrote in its chat (it starts the loop): that line is the hand-over, no other is said. */
export function homeLoopHandedByLine(loop: HomeTaskLoop): boolean {
  return loop.said.some((said) => said.at === loop.startedAt)
}

const NOT_YET = Number.POSITIVE_INFINITY

/** Whether a step's moment has come: a live loop's step is there once written, whatever the clock last read. */
export function homeLoopReached(loop: HomeTaskLoop, at: number, now: number): boolean {
  return loop.live ? Number.isFinite(at) : now >= at
}

export function homeLoopQuestionAt(loop: HomeTaskLoop): number {
  return loop.live ? (loop.plan?.at ?? NOT_YET) : loop.startedAt + HOME_LOOP_FIRST_WORK_MS
}

/** When the result arrives; null until I have answered the question. */
export function homeLoopDraftAt(loop: HomeTaskLoop): number | null {
  if (!loop.answer) {
    return null
  }
  return loop.live ? (loop.work?.at ?? NOT_YET) : loop.answer.at + HOME_LOOP_SECOND_WORK_MS
}

/** When the agent's step for a line I wrote after its result arrives. */
export function homeLoopStepAt(loop: HomeTaskLoop, said: HomeTaskLoop['said'][number]): number {
  return loop.live ? (said.work?.at ?? NOT_YET) : said.at + HOME_LOOP_FOLLOW_UP_MS
}

/** The lines I wrote after the agent's result: each one the agent takes and works on, oldest first. */
export function homeLoopFollowUps(loop: HomeTaskLoop): HomeTaskLoop['said'] {
  const draftAt = homeLoopDraftAt(loop)
  return loop.chatOnly || draftAt === null ? [] : loop.said.filter((said) => said.at >= draftAt)
}

export function homeLoopPhase(loop: HomeTaskLoop, now: number): HomeLoopPhase {
  if (loop.chatOnly) {
    return 'confirmed'
  }
  if (!homeLoopReached(loop, homeLoopQuestionAt(loop), now)) {
    return 'working'
  }
  const draftAt = homeLoopDraftAt(loop)
  if (draftAt === null) {
    return 'question'
  }
  const taken = homeLoopFollowUps(loop).at(-1)
  if (
    !homeLoopReached(loop, draftAt, now) ||
    (taken && !homeLoopReached(loop, homeLoopStepAt(loop, taken), now))
  ) {
    return 'working'
  }
  return loop.final ? 'confirmed' : 'result'
}
