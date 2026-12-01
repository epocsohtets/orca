import { create } from 'zustand'
import type { HomeLoopStep } from './home-task-loop'

/** The model's reply so far for the step a task's agent is writing now; gone when the step is written. */
export const useTaskAgentProgress = create<
  Record<string, { step: HomeLoopStep; raw: string; files: string[] }>
>(() => ({}))

/** `files`: the names in the task's folder the step reads, known before the first word arrives. */
export function setTaskAgentProgress(
  taskId: string,
  step: HomeLoopStep,
  raw: string | null,
  files?: string[]
): void {
  useTaskAgentProgress.setState((state) => {
    if (raw !== null) {
      return { ...state, [taskId]: { step, raw, files: files ?? state[taskId]?.files ?? [] } }
    }
    const { [taskId]: _done, ...rest } = state
    return rest
  }, true)
}
