import type { HomeDayEndSaved } from './home-day-end'
import type {
  HomeLoopPhase,
  HomeProposal,
  HomeTaskLoop,
  HomeTaskNote,
  HomeTaskRecord,
  InaxStatus
} from './home-task-loop'

/** Who is on a task right now. Null is "mine to do". */
export type HomeTaskWho = 'agentWorking' | 'waiting' | 'draft' | 'blocked' | null
export type HomeDue = 'overdue' | 'today' | 'tomorrow' | 'week'
export type HomeProjectId = 'campaign' | 'promo' | 'support' | 'brand'
export type HomeTaskTab = 'today' | 'waiting' | 'late' | 'done'
export type HomeAgentState = 'waiting' | 'working' | 'blocked' | 'idle'

export type HomeChoice = { id: string; label: string; recommended?: boolean }

export type HomeTask = {
  id: string
  title: string
  /** Unset for an inAX task: inAX classic tasks have no project here. */
  project?: HomeProjectId
  due: HomeDue
  dueLabel: string
  /** The due day's start, for a task read from inAX with a due date. */
  dueAt?: number
  /** The organization task (조직과제) an inAX task is linked to, by its title. */
  orgTask?: string
  done: boolean
  who: HomeTaskWho
  /** The line beside the title: who has it and for how long. */
  whoLabel?: string
  /** What a blocked task waits on, as its item's wait line says it. */
  waitLabel?: string
  /** The minute of the sample day it began waiting: its agent's last activity. */
  waitSince?: number
  /** That moment on today's clock, so the item's wait line says it as Home's agent table does. */
  waitAt?: number
  agentId?: string
  /** A question waiting on me; the row answers it in place. */
  question?: string
  choices?: HomeChoice[]
  /** Something a meeting waits on me for (an offer, follow-ups to sort): listed under Needs me, not a task. */
  meetingId?: string
  /** An invitation to `meetingId` I have not answered: its row answers it with 참석 / 불참. */
  invitation?: boolean
  /** A meeting's question to me (an invitation, a request to see minutes), not a 업무: only 내 확인 필요 lists it. */
  meetingAsk?: boolean
  /** Pola (inAX's agent) waits on my answer in this thread; with no 업무 of mine, the row is not a 업무. */
  polaAsk?: { threadId: string; title: string; at: number }
  /** Not a 업무 (a Pola thread with no 업무 of mine): only 내 확인 필요 lists it. */
  notWork?: true
  /** The evening's 오늘 업무 정리: one row that walks the 업무 touched today; not a 업무, only 내 확인 필요 lists it. */
  pass?: true
  /** The title of `meetingId`, for its item's chat row. */
  meetingTitle?: string
  /** Who asks what the row waits on, when it is a person or the meeting agent rather than a task agent. */
  askedBy?: string
  /** A follow-up task: the meeting it came from and the sentence it rests on. */
  origin?: { meetingId: string; turnId: string | null }
  /** Set when the task belongs to someone else: it opens, but I cannot start or finish it. */
  assignee?: string
  detail: string
  /** Today's one-line update for this task, as it would be reported. */
  report?: string
  /** Its status on inAX; set for every task once the board is built. */
  status?: InaxStatus
  /** An inAX task's body, as markdown. */
  body?: string
  /** inAX's own status value, for a task read from inAX: the board's column, mapped or not. */
  inaxStatus?: string
  /** When inAX last changed the task, for a task read from inAX. */
  updatedAt?: number
  /** Progress notes on inAX, oldest first. */
  notes?: HomeTaskNote[]
  /** Where my conversation with its agent stands, when I started one. */
  loop?: HomeLoopPhase
  /** When its status last went to inAX from my own hand. */
  statusAt?: number
  /** Who sent the mail it was made from, by name, as a mail list shows it. */
  from?: string
  /** When it was made from a dropped mail or file. */
  receivedAt?: number
  /** When it was made on inAX, for a task read from inAX. */
  createdAt?: number
  /** The folder made for it when I started it with an agent. */
  folder?: string
  /** What the agent would put on inAX for its finished draft; it shows only on the day-end card. */
  proposal?: HomeProposal
  /** The agent's draft exists and is attached to the task. */
  hasDraft?: boolean
  /** What that draft is called. */
  outputName?: string
}

export type HomeAgent = {
  id: string
  name: string
  taskId?: string
  doing: string
  state: HomeAgentState
  /** The state in the task's own words, so one task reads the same in both lists. */
  stateLabel?: string
  /** 0 none, 1 plan, 2 work, 3 review. */
  stage: 0 | 1 | 2 | 3
  last: string
  /** The end of its conversation, shown when the row opens. */
  lines: string[]
}

export type HomeRecordAnswer = { taskId: string } | 'notWork'

/** What survives a reload. */
export type HomeBoardState = {
  /** Task id to the choice I gave. */
  answers: Record<string, string>
  records: Record<string, HomeRecordAnswer>
  addedTasks: { id: string; title: string; agent?: boolean }[]
  doneTaskIds: string[]
  /** What I saved from the day-end cards, newest last; each entry holds what Undo takes back. */
  dayEnd: HomeDayEndSaved[]
  /** Task id to my conversation with its agent. */
  loops: Record<string, HomeTaskLoop>
  /** Task id to what I confirmed onto inAX. */
  inax: Record<string, HomeTaskRecord>
  /** Task id to the mail or files it was made from by a drop on Home. */
  dropped: Record<string, HomeDroppedFrom>
}

export type HomeDroppedFrom = { from: string | null; at: number }

/** A task's sender and arrival, when a drop made it. */
export function homeDroppedFields(
  dropped: HomeDroppedFrom | undefined
): Pick<HomeTask, 'from' | 'receivedAt'> {
  return dropped ? { ...(dropped.from ? { from: dropped.from } : {}), receivedAt: dropped.at } : {}
}

export const EMPTY_HOME_BOARD_STATE: HomeBoardState = {
  answers: {},
  records: {},
  addedTasks: [],
  doneTaskIds: [],
  dayEnd: [],
  loops: {},
  inax: {},
  dropped: {}
}

/**
 * The task list as it stands after what I did: an answered question hands the task back to its agent, tasks I
 * added join the list, and tasks I finished are done.
 */
export function applyHomeBoardState(
  tasks: readonly HomeTask[],
  state: HomeBoardState,
  labels: {
    resumed: string
    addedDue: string
    addedAgent: string
    doneReport: string
  }
): HomeTask[] {
  const next: HomeTask[] = []
  for (const task of tasks) {
    const answered = state.answers[task.id] !== undefined
    next.push(
      answered && task.who === 'waiting'
        ? {
            ...task,
            who: 'agentWorking',
            whoLabel: labels.resumed,
            question: undefined
          }
        : task
    )
  }
  for (const added of state.addedTasks) {
    const dropped = state.dropped[added.id]
    next.push({
      id: added.id,
      title: added.title,
      // A task made from a drop is mine, not the sample team's project.
      ...(dropped ? homeDroppedFields(dropped) : { project: 'campaign' as const }),
      due: 'today',
      dueLabel: labels.addedDue,
      done: false,
      who: added.agent ? 'agentWorking' : null,
      whoLabel: added.agent ? labels.addedAgent : undefined,
      detail: ''
    })
  }
  // A task I finished today reports that I did, in my own words.
  return next.map((task) =>
    state.doneTaskIds.includes(task.id) ? { ...task, done: true, report: labels.doneReport } : task
  )
}

const WEEK_MS = 7 * 86_400_000

/**
 * What needs me today first: 내 확인 필요, then late, due today, due this week, in progress, the rest. Within
 * one, the earlier due date first.
 */
export function sortHomeTasks(tasks: readonly HomeTask[], now = Date.now()): HomeTask[] {
  const rank = (task: HomeTask): number => {
    // 오늘 업무 정리 leads 내 확인 필요 (owner, item 156, drawing 가).
    if (task.pass) {
      return -1
    }
    if (homeTaskNeedsMe(task)) {
      return 0
    }
    if (task.done) {
      return 6
    }
    // What I made today (a drop on Home, a meeting's follow-up, 새 업무) and what an agent is on come next: the
    // work I just started. inAX's createdAt holds it across restarts.
    const madeAt = task.receivedAt ?? task.createdAt
    if (
      (madeAt !== undefined && madeAt >= new Date(now).setHours(0, 0, 0, 0)) ||
      task.loop === 'working' ||
      task.loop === 'result'
    ) {
      return 0.5
    }
    if (task.due === 'overdue' || task.due === 'today') {
      return task.due === 'overdue' ? 1 : 2
    }
    const thisWeek = task.dueAt !== undefined ? task.dueAt < now + WEEK_MS : Boolean(task.dueLabel)
    if (thisWeek) {
      return 3
    }
    return task.status === 'inProgress' || task.who === 'agentWorking' ? 4 : 5
  }
  // Late ones most recent first: the oldest are the least likely to be today's work.
  const byDue = (a: HomeTask, b: HomeTask): number =>
    a.due === 'overdue' && b.due === 'overdue'
      ? (b.dueAt ?? 0) - (a.dueAt ?? 0)
      : (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity)
  return [...tasks].sort((a, b) => rank(a) - rank(b) || byDue(a, b))
}

/** The board's tasks of one of Home's tabs: what its 「모두 보기 N」 counts and opens. */
export function homeBoardList(boardTasks: readonly HomeTask[], tab: HomeTaskTab): HomeTask[] {
  return boardTasks.filter((task) => homeTaskTab(task).includes(tab))
}

/** Home's rows of one tab: outside 지연, at most three late ones, so today's and this week's work shows. */
export function homeShownTasks(
  sorted: readonly HomeTask[],
  tab: HomeTaskTab,
  rows: number
): HomeTask[] {
  let late = 0
  return sorted
    .filter(
      (task) =>
        tab === 'late' ||
        task.due !== 'overdue' ||
        task.done ||
        homeTaskNeedsMe(task) ||
        ++late <= 3
    )
    .slice(0, rows)
}

/** A task an agent can be started on, whatever its status: open, mine, and with no agent on it yet. One rule for
 *  Home's row, the board's card and the task's panel. */
export function homeTaskStartable(task: HomeTask): boolean {
  return (
    task.loop === undefined && task.who === null && !task.done && !task.assignee && !task.meetingId
  )
}

/** 내 확인 필요: my answer or decision is awaited (an agent's question, a meeting's invitation, the evening's
 *  오늘 업무 정리). One rule for Home's tab, the item panel's group and the board's chip; a task waiting on someone
 *  else, with a draft up, or inside 오늘 업무 정리 is not it. */
export function homeTaskNeedsMe(task: { who?: HomeTaskWho; done: boolean }): boolean {
  return task.who === 'waiting' && !task.done
}

export function homeTaskTab(task: HomeTask): HomeTaskTab[] {
  if (task.done) {
    return ['done']
  }
  const tabs: HomeTaskTab[] = []
  // Remaining is 업무 only, so it counts what the Work board counts; a meeting's question waits in Needs me.
  if (!task.meetingAsk && !task.pass && !task.notWork) {
    tabs.push('today')
  }
  if (homeTaskNeedsMe(task)) {
    tabs.push('waiting')
  }
  // One kind per count: late is past its date. Awaiting a reply is the row's chip, not a second kind here.
  if (task.due === 'overdue') {
    tabs.push('late')
  }
  return tabs
}

/** The agent on a task, by the name Home's agent list gives it: one name for one agent everywhere. */
export function homeAgentName(
  agents: readonly HomeAgent[],
  task: Pick<HomeTask, 'id' | 'agentId'>
): string | undefined {
  // The meeting agent and Pola ask on a task without being its agent.
  const on = (agent: HomeAgent): boolean =>
    agent.id !== 'meeting' &&
    !agent.id.startsWith('pola:') &&
    (agent.id === task.agentId || agent.taskId === task.id)
  return agents.find(on)?.name
}

const AGENT_ORDER: Record<HomeAgentState, number> = {
  waiting: 0,
  blocked: 1,
  working: 2,
  idle: 3
}

/** Agents with their state after my answers; the ones waiting on me come first. */
export function orderHomeAgents(
  agents: readonly HomeAgent[],
  tasks: readonly HomeTask[],
  meetingRecording: boolean,
  labels: { resumedLast: string; recording: string }
): HomeAgent[] {
  const stillWaiting = new Set(
    tasks.filter((task) => task.who === 'waiting').map((task) => task.agentId)
  )
  return agents
    .map((agent): HomeAgent => {
      if (agent.id === 'meeting' && meetingRecording) {
        return {
          ...agent,
          state: 'working',
          stage: 2,
          doing: labels.recording,
          last: labels.resumedLast
        }
      }
      if (agent.state === 'blocked') {
        const task = tasks.find((entry) => entry.id === agent.taskId)
        // Its task's wait cleared by my status pick: nothing waits any more.
        if (task && task.who !== 'blocked') {
          return { ...agent, state: 'idle' }
        }
        return task ? { ...agent, stateLabel: task.whoLabel } : agent
      }
      return agent.state === 'waiting' && !stillWaiting.has(agent.id)
        ? { ...agent, state: 'working', stage: 2, last: labels.resumedLast }
        : agent
    })
    .sort((a, b) => AGENT_ORDER[a.state] - AGENT_ORDER[b.state])
}
