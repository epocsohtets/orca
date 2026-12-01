import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { taskFolderName } from './inax-task-folder-move'

type TaskLoopPlace = { workspaceId?: string; folder?: string; startedAt?: number }

/** The task whose workspace this is: the first started of the tasks that have it; null for every other workspace. */
export function taskIdOfWorkspace(
  loops: Record<string, TaskLoopPlace>,
  workspaceKey: string | null
): string | null {
  if (!workspaceKey) {
    return null
  }
  const having = Object.keys(loops).filter(
    (taskId) =>
      loops[taskId].workspaceId !== undefined &&
      folderWorkspaceKey(loops[taskId].workspaceId) === workspaceKey
  )
  // Two tasks of one title shared a folder before each had its own: the first started keeps it.
  return having.sort((a, b) => (loops[a].startedAt ?? 0) - (loops[b].startedAt ?? 0))[0] ?? null
}

/** The task's own workspace: none while a task started before it holds the workspace it has. */
export function ownTaskWorkspaceId(
  loops: Record<string, TaskLoopPlace>,
  taskId: string
): string | undefined {
  const workspaceId = loops[taskId]?.workspaceId
  return workspaceId && taskIdOfWorkspace(loops, folderWorkspaceKey(workspaceId)) === taskId
    ? workspaceId
    : undefined
}

/** The task's folder name in `parent`: its title, numbered when another task's own folder has that name. */
export function ownTaskFolderName(
  loops: Record<string, TaskLoopPlace>,
  taskId: string,
  title: string,
  parent: string
): string {
  const taken = new Set(
    Object.entries(loops)
      .filter(([id]) => id !== taskId && ownTaskWorkspaceId(loops, id) !== undefined)
      .map(([, loop]) => loop.folder)
  )
  for (let n = 1; ; n++) {
    const name = n === 1 ? title : `${title} (${n})`
    if (!taken.has(`${parent}${parent.includes('\\') ? '\\' : '/'}${taskFolderName(name)}`)) {
      return name
    }
  }
}

/** The name a task's conversation keeps its draft and its composer under. */
export function workTaskChatId(taskId: string): string {
  return `work:${taskId}`
}
