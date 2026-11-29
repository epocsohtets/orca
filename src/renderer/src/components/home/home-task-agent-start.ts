import { openInaxTask } from '@/components/task-page/inax/inax-source-selection'
import { isViewingAsMe } from '@/components/meetings/meeting-people'
import { startHomeLoop } from './home-board-actions'
import { homeTaskStartable, type HomeTask } from './home-board'

/** 에이전트와 시작, from a task's row, card or panel: its agent starts and its conversation opens. */
export function startTaskWithAgent(task: Pick<HomeTask, 'id' | 'title' | 'status'>): void {
  startHomeLoop(task.id, task.title, task.status)
  openInaxTask(task.id)
}

/** The panel's 에이전트와 시작 for a task, when the row and the card would offer it too. */
export function panelTaskStart(
  tasks: readonly HomeTask[],
  taskId: string | null | undefined,
  viewerId: string
): (() => void) | undefined {
  const task = tasks.find((entry) => entry.id === taskId)
  return task && isViewingAsMe(viewerId) && homeTaskStartable(task)
    ? () => startTaskWithAgent(task)
    : undefined
}
