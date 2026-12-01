import type { HomeAgent, HomeBoardState, HomeChoice, HomeTask } from './home-board'
import {
  homeLoopFollowUps,
  homeLoopPhase,
  type HomeTaskLoop,
  type InaxStatus
} from './home-task-loop'

export const HOME_LOOP_AGENT_ID = 'task-agent'

/**
 * Tasks as inAX and my conversations leave them. A status comes from the sample, from my own hand (starting a
 * task, moving its card) or from a day-end card I saved; an agent never changes it.
 */
export function applyHomeTaskLoops(
  tasks: readonly HomeTask[],
  state: Pick<HomeBoardState, 'loops' | 'inax'>,
  now: number,
  script: (
    task: HomeTask,
    loop: HomeTaskLoop
  ) => {
    question: string
    choices: HomeChoice[]
    /** Null when nothing was prepared for the task: the agent then has nothing to propose. */
    draft: string | null
    /** What the draft is called. */
    output: string
    note: string
    /** Its step for a line I wrote after its result; absent, it works on the line for a moment and stops. */
    followUp?: (said: HomeTaskLoop['said'][number]) => string
  },
  labels: {
    working: (minutes: number) => string
    question: string
    result: string
    confirmed: (status: InaxStatus) => string
    /** Its agent could not write a step: it waits on me to try again. */
    failed: string
  }
): HomeTask[] {
  return tasks.map((task) => {
    const record = state.inax[task.id]
    const status: InaxStatus =
      record?.status ??
      task.status ??
      (task.done ? 'done' : task.who === null || task.meetingId ? 'todo' : 'inProgress')
    const loop = state.loops[task.id]
    // A status I picked is the task's whole state: a wait on someone's reply goes with it (owner, item 93).
    const picked = record?.status !== undefined && task.who === 'blocked'
    const base = {
      ...task,
      ...(picked ? { who: null, whoLabel: undefined } : {}),
      status,
      statusAt: record?.statusAt,
      done: status === 'done',
      // Notes from before the sample day come first; what I save adds to them.
      notes: [...(task.notes ?? []), ...(record?.notes ?? [])]
    }
    // A conversation I opened by writing on the task asks and drafts nothing: the task stays as it is.
    if (!loop || loop.chatOnly) {
      return loop ? { ...base, folder: loop.folder } : base
    }
    const scripted = script(task, loop)
    const reached = homeLoopPhase(loop, now)
    const taken = homeLoopFollowUps(loop).at(-1)
    // With no draft there is no result: after my answer the agent keeps working.
    const phase =
      scripted.draft === null && loop.answer && reached !== 'question' ? 'working' : reached
    const mine = {
      ...base,
      loop: phase,
      folder: loop.folder,
      agentId: `${HOME_LOOP_AGENT_ID}:${task.id}`,
      question: undefined
    }
    if (phase === 'working' && loop.failed) {
      return { ...mine, who: 'waiting', whoLabel: labels.failed }
    }
    if (phase === 'working') {
      const since = taken?.at ?? loop.answer?.at ?? loop.startedAt
      return {
        ...mine,
        who: 'agentWorking',
        whoLabel: labels.working(Math.floor((now - since) / 60_000))
      }
    }
    if (phase === 'question') {
      const { question, choices } = scripted
      return {
        ...mine,
        who: 'waiting',
        whoLabel: labels.question,
        question,
        choices
      }
    }
    if (phase === 'result') {
      // Not "waiting": the proposal asks nothing of me until I open the day-end cards.
      return {
        ...mine,
        who: 'draft',
        whoLabel: labels.result,
        hasDraft: true,
        outputName: scripted.output,
        // inAX classic has no 검토 요청: on a real inAX task the agent proposes 진행 중.
        proposal: { status: task.inaxStatus ? 'inProgress' : 'review', note: scripted.note }
      }
    }
    return {
      ...mine,
      hasDraft: true,
      outputName: scripted.output,
      who: 'draft',
      whoLabel: labels.confirmed(status)
    }
  })
}

/** One task agent per task I started with an agent, in its task's state. */
export function homeLoopAgents(
  tasks: readonly HomeTask[],
  name: string,
  last: string
): HomeAgent[] {
  return tasks.flatMap((task) =>
    task.loop
      ? [
          {
            id: `${HOME_LOOP_AGENT_ID}:${task.id}`,
            name,
            taskId: task.id,
            doing: task.title,
            state:
              task.loop === 'working' ? 'working' : task.who === 'waiting' ? 'waiting' : 'idle',
            stage: task.loop === 'working' ? 2 : task.loop === 'question' ? 1 : 3,
            last,
            lines: []
          }
        ]
      : []
  )
}
