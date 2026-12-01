import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { ensureTaskWorkspace } from '@/components/work/work-task-workspace'
import { homeStatusMovedLine } from './home-task-loop-script'
import { runHomeDemoTaskWork, runTaskAgentPlan } from './home-task-demo-work'
import { useHomeBoardStore } from './home-board-store'
import type { HomeBoardState, HomeRecordAnswer } from './home-board'
import { HOME_SAMPLE_SCRIPT_TASK_IDS, type InaxStatus } from './home-task-loop'
import {
  HOME_RECORD_NOT_WORK,
  saveHomeDayEndTask,
  undoHomeDayEnd,
  type HomeDayEndSave
} from './home-day-end'
import { assignFollowUps, useMeetings } from '@/components/meetings/meetings-store'
import { isInaxTask, moveInaxTask, useInaxStore } from '@/lib/inax/inax-store'

/** A status I set by hand goes to inAX at once: no card, no confirmation. */
function withStatus(
  state: HomeBoardState,
  taskId: string,
  status: InaxStatus,
  at: number
): Pick<HomeBoardState, 'inax' | 'doneTaskIds'> {
  const done = state.doneTaskIds.filter((id) => id !== taskId)
  return {
    doneTaskIds: status === 'done' ? [...done, taskId] : done,
    inax: {
      ...state.inax,
      [taskId]: {
        notes: state.inax[taskId]?.notes ?? [],
        status,
        statusAt: at
      }
    }
  }
}

/** Moves a task's card: the board's status is the task's status on inAX. */
export function setHomeTaskStatus(taskId: string, status: InaxStatus, title?: string): void {
  // shortcut: inAX is this window's sample store, so "sync" is this write; with a backend it is the call the
  // board's Linear sync makes (workspace-board-task-status-sync), and a failure puts the card back.
  useHomeBoardStore.setState((state) => withStatus(state, taskId, status, Date.now()))
  if (title) {
    toast.success(homeStatusMovedLine(translate, title, status))
  }
}

/**
 * Hands a task to its agent: the conversation starts, a "to do" task is in progress at once (on inAX too), and
 * its workspace is made. Starting again keeps the conversation that exists.
 */
export function startHomeLoop(
  taskId: string,
  title: string,
  status: InaxStatus = 'todo',
  at = Date.now()
): void {
  const known = useHomeBoardStore.getState().loops[taskId]
  if (known && !known.chatOnly) {
    return
  }
  // Starting is my own act: a real inAX task still to do moves to 진행 중 on inAX; any other status stays.
  const inax = isInaxTask(taskId)
  const inaxStatus = inax
    ? useInaxStore.getState().tasks?.find((task) => task.id === taskId)?.status
    : undefined
  const moveOnInax = inaxStatus === 'PENDING' || inaxStatus === 'BACKLOG'
  const keepStatus = inax && !moveOnInax
  useHomeBoardStore.setState((state) => ({
    // Handed over after a line I wrote: the same conversation, now with the agent on the task.
    loops: {
      ...state.loops,
      [taskId]: {
        startedAt: at,
        said: known?.said ?? [],
        folder: known?.folder,
        workspaceId: known?.workspaceId,
        ...(keepStatus ? { keepStatus: true as const } : {}),
        // Its agent's words are the model's; a sample task with a script of its own keeps that.
        ...(HOME_SAMPLE_SCRIPT_TASK_IDS.includes(taskId) ? {} : { live: true as const, title })
      }
    },
    ...(status === 'todo' && !inax ? withStatus(state, taskId, 'inProgress', at) : {})
  }))
  if (moveOnInax) {
    void moveInaxTask(taskId, 'IN_PROGRESS')
  }
  void ensureTaskWorkspace(taskId, title)
  void runTaskAgentPlan(taskId)
}

/**
 * The task's conversation, made when I first write on a task I have not handed over: the comment box and the
 * chat tab are one conversation for every task.
 */
export function ensureHomeTaskChat(taskId: string, title: string): Promise<string | null> {
  if (!useHomeBoardStore.getState().loops[taskId]) {
    useHomeBoardStore.setState((state) => ({
      loops: {
        ...state.loops,
        [taskId]: { startedAt: Date.now(), said: [], chatOnly: true }
      }
    }))
  }
  return ensureTaskWorkspace(taskId, title)
}

/** My answer to the agent's question: one of its choices, or my own words. */
export function answerHomeLoop(taskId: string, choiceId: string | null, text?: string): void {
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    return loop
      ? {
          loops: {
            ...state.loops,
            [taskId]: { ...loop, answer: { choiceId, text, at: Date.now() } }
          }
        }
      : state
  })
  void runHomeDemoTaskWork(taskId)
}

/** A line I write in an inAX task's chat: the conversation holds it; only the item's comment box writes to inAX. */
export function sayHomeTask(taskId: string, text: string, at = Date.now()): void {
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    return loop
      ? { loops: { ...state.loops, [taskId]: { ...loop, said: [...loop.said, { at, text }] } } }
      : state
  })
  // The agent takes the line: a demo task's agent runs its work again on it.
  void runHomeDemoTaskWork(taskId, at)
}

/**
 * What I write on a task, from its item's comment box or its chat: one progress note on inAX, and my line in
 * the conversation when the task has one. Returns the note's id.
 */
export function commentHomeTask(
  taskId: string,
  text: string,
  at = Date.now(),
  title?: string
): string {
  const id = `note-${at}`
  if (title) {
    void ensureHomeTaskChat(taskId, title)
  }
  useHomeBoardStore.setState((state) => {
    const record = state.inax[taskId]
    const loop = state.loops[taskId]
    return {
      inax: {
        ...state.inax,
        [taskId]: {
          ...record,
          notes: [
            ...(record?.notes ?? []),
            {
              id,
              at,
              text,
              status: record?.status ?? 'inProgress',
              by: 'me',
              statusChanged: false
            }
          ]
        }
      },
      ...(loop
        ? {
            loops: {
              ...state.loops,
              [taskId]: { ...loop, said: [...loop.said, { at, text }] }
            }
          }
        : {})
    }
  })
  void runHomeDemoTaskWork(taskId, at)
  return id
}

/**
 * One day-end pass asks at most one question per task: answering its agent's question in the evening settles the
 * day for it, so no status question follows. Marked as a saved card that saved nothing.
 */
export function settleHomeDayEnd(taskId: string): void {
  useHomeBoardStore.setState((state) =>
    state.dayEnd.some((entry) => entry.kind === 'task' && entry.id === taskId)
      ? state
      : {
          dayEnd: [
            ...state.dayEnd,
            {
              kind: 'task',
              id: taskId,
              noteId: null,
              status: null,
              prevStatus: null,
              closedLoop: false,
              at: Date.now()
            }
          ]
        }
  )
}

/** Saves one day-end card: from here colleagues see it. */
export function saveHomeDayEnd(save: HomeDayEndSave): void {
  if (save.kind === 'task') {
    useHomeBoardStore.setState((state) => saveHomeDayEndTask(state, { ...save, at: Date.now() }))
  } else if (save.kind === 'meeting') {
    if (save.rows.length === 0) {
      return
    }
    const before = new Set(useMeetings.getState().tasks.map((task) => task.id))
    assignFollowUps(save.meetingId, save.rows)
    const taskIds = useMeetings
      .getState()
      .tasks.filter((task) => !before.has(task.id))
      .map((task) => task.id)
    useHomeBoardStore.setState((state) => ({
      dayEnd: [...state.dayEnd, { kind: 'meeting', id: save.meetingId, taskIds, at: Date.now() }]
    }))
  } else {
    useHomeBoardStore.setState((state) => ({
      records: {
        ...state.records,
        ...Object.fromEntries(
          save.answers.map(({ recordId, answer }) => [
            recordId,
            answer === HOME_RECORD_NOT_WORK ? ('notWork' as const) : { taskId: answer }
          ])
        )
      },
      dayEnd: [
        ...state.dayEnd,
        {
          kind: 'records',
          id: 'records',
          recordIds: save.answers.map((entry) => entry.recordId),
          at: Date.now()
        }
      ]
    }))
  }
}

/** Takes back what one saved day-end card sent. */
export function undoHomeDayEndAt(index: number): void {
  const undone = undoHomeDayEnd(useHomeBoardStore.getState(), index)
  const taken = undone.meetingTaskIds
  // The follow-up tasks go, and each follow-up is open again, as before it was assigned.
  useMeetings.setState((state) => ({
    tasks: state.tasks.filter((task) => !taken.includes(task.id)),
    meetings: state.meetings.map((meeting) => ({
      ...meeting,
      followUps: meeting.followUps.map((followUp) =>
        followUp.taskId && taken.includes(followUp.taskId)
          ? { ...followUp, taskId: null }
          : followUp
      )
    }))
  }))
  useHomeBoardStore.setState(undone.state)
}

/** My answer to a day record; null takes the answer back. */
export function answerHomeRecord(recordId: string, answer: HomeRecordAnswer | null): void {
  useHomeBoardStore.setState((state) => {
    const records = { ...state.records }
    delete records[recordId]
    if (answer) {
      records[recordId] = answer
    }
    return { records }
  })
}
