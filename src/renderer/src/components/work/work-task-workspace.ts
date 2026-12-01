import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { activateAndRevealFolderWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { onSidebarFolderOpen } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { openRoomTab } from '@/lib/bot-group-catalog'
import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { isInaxTask, useInaxStore } from '@/lib/inax/inax-store'
import { moveInaxTaskFolders, taskFolderName } from './inax-task-folder-move'
import {
  ownTaskFolderName,
  ownTaskWorkspaceId,
  taskIdOfWorkspace,
  workTaskChatId
} from './work-task-workspace-owner'
import { useHomeBoardStore } from '@/components/home/home-board-store'
import { nativeChatOpenFileLinkClick } from '@/components/native-chat/links/actions/native-chat-open-file-link-click'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { homeLoopQuestionAt } from '@/components/home/home-task-loop'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { SYSTEM_APP_FILE } from '@/lib/office-file-system-app'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

// shortcut: a task's conversation is a room tab (Orca's chat tab with no provider session behind it), because
// the task's agent is scripted; open a structured agent session in the workspace when a real agent takes tasks.
const TASK_ROOM_PREFIX = 'work-task:'

export function taskRoomId(taskId: string): string {
  return `${TASK_ROOM_PREFIX}${taskId}`
}

/** The task a room tab holds; null for a bot group's room. */
export function taskIdOfRoom(roomId: string): string | null {
  return roomId.startsWith(TASK_ROOM_PREFIX) ? roomId.slice(TASK_ROOM_PREFIX.length) : null
}

const creating = new Map<string, Promise<string | null>>()

// The sample's tasks keep their folders in one folder of their own, so starting over can remove them and
// never touches another folder of the work folder location.
const SAMPLE_TASK_FOLDER = 'orca-sample-tasks'
// A real inAX task's folder is the person's work: its own root, which starting the sample over never touches.
const INAX_TASK_FOLDER = 'inax-tasks'

function pathSeparator(root: string): string {
  return root.includes('\\') ? '\\' : '/'
}

function sampleTaskRoot(root: string): string {
  return `${root}${pathSeparator(root)}${SAMPLE_TASK_FOLDER}`
}

/**
 * Real inAX tasks' folders made under the sample's root before they had their own move there once, files and all,
 * so starting the sample over can never reach them. Runs when my inAX tasks first arrive in this window.
 */
async function moveInaxTaskFoldersOutOfSample(): Promise<void> {
  const root = useAppStore.getState().settings?.workspaceDir
  const tasks = useInaxStore.getState().tasks
  if (!root || !tasks) {
    return
  }
  const store = useAppStore.getState()
  await store.fetchFolderWorkspaces({ runtimeEnvironmentId: null })
  const moved = await moveInaxTaskFolders({
    fromRoot: sampleTaskRoot(root),
    toRoot: `${root}${pathSeparator(root)}${INAX_TASK_FOLDER}`,
    inaxFolderNames: new Set(tasks.map((task) => taskFolderName(task.title))),
    workspaces: selectFolderWorkspaces(useAppStore.getState()).filter(
      (workspace) => !workspace.connectionId
    ),
    exists: (path) =>
      window.api.fs.stat({ filePath: path }).then(
        () => true,
        () => false
      ),
    makeDir: (dirPath) => window.api.fs.createDir({ dirPath }).catch(() => undefined),
    rename: (oldPath, newPath) => window.api.fs.rename({ oldPath, newPath }),
    setFolder: async (id, folderPath) => {
      await useAppStore.getState().updateFolderWorkspace(id, { folderPath })
    }
  }).catch(() => [])
  if (moved.length === 0) {
    return
  }
  useHomeBoardStore.setState((state) => ({
    loops: Object.fromEntries(
      Object.entries(state.loops).map(([taskId, loop]) => {
        const entry = moved.find((move) => move.from === loop.folder)
        return [taskId, entry ? { ...loop, folder: entry.to } : loop]
      })
    )
  }))
}

// Once per window, when both the work folder location and my inAX tasks are known.
if (typeof window !== 'undefined' && window.api?.fs) {
  let done = false
  const stops: (() => void)[] = []
  const tryMove = (): void => {
    if (done || !useAppStore.getState().settings?.workspaceDir || !useInaxStore.getState().tasks) {
      return
    }
    done = true
    stops.forEach((stop) => stop())
    void moveInaxTaskFoldersOutOfSample()
  }
  stops.push(useInaxStore.subscribe(tryMove), useAppStore.subscribe(tryMove))
  tryMove()
}

/** Starting the sample over: the workspaces the sample's tasks made, and their folders, go to the trash. */
export function removeSampleTaskWorkspaces(): Promise<void> {
  return removeWorkFolderWorkspaces(SAMPLE_TASK_FOLDER)
}

/** `pnpm demo:reset`: the folders inAX tasks made too, real or not, and their workspaces. */
export function removeInaxTaskWorkspaces(): Promise<void> {
  return removeWorkFolderWorkspaces(INAX_TASK_FOLDER)
}

/** The workspaces under one folder of the work folder location, then that folder, go to the trash. */
export async function removeWorkFolderWorkspaces(folderName: string): Promise<void> {
  const root = useAppStore.getState().settings?.workspaceDir
  if (!root) {
    return
  }
  const sample = `${root}${pathSeparator(root)}${folderName}`
  const inside = `${sample}${pathSeparator(root)}`
  const store = useAppStore.getState()
  await store.fetchFolderWorkspaces({ runtimeEnvironmentId: null })
  for (const workspace of selectFolderWorkspaces(useAppStore.getState())) {
    if (!workspace.connectionId && workspace.folderPath.startsWith(inside)) {
      await store.deleteFolderWorkspace(workspace.id)
    }
  }
  // Not permanent: the folder goes to the trash, where a file someone put there by hand can be found.
  await window.api.fs.deletePath({ targetPath: sample, recursive: true }).catch(() => undefined)
}

/**
 * A sample's folder workspace, in its own folder under the work folder location, in the root group named
 * `groupName`; made the first time, found again after. Null without a work folder location.
 */
export async function ensureSampleFolderWorkspace({
  sampleFolder,
  name,
  title,
  groupName
}: {
  sampleFolder: string
  name: string
  title: string
  groupName: string
}): Promise<string | null> {
  const root = useAppStore.getState().settings?.workspaceDir
  if (!root) {
    return null
  }
  const sample = `${root}${pathSeparator(root)}${sampleFolder}`
  const folder = `${sample}${pathSeparator(root)}${taskFolderName(name)}`
  await window.api.fs.createDir({ dirPath: sample }).catch(() => undefined)
  // An existing folder of that name is the same sample's folder from an earlier start.
  await window.api.fs.createDir({ dirPath: folder }).catch(() => undefined)
  const store = useAppStore.getState()
  await store.fetchFolderWorkspaces({ runtimeEnvironmentId: null })
  let workspace = selectFolderWorkspaces(useAppStore.getState()).find(
    (entry) => entry.folderPath === folder && !entry.connectionId
  )
  if (!workspace) {
    // shortcut: the group is found by its name; give it an id in settings when the person can rename it.
    const group =
      useAppStore
        .getState()
        .projectGroups.find(
          (entry) => entry.name === groupName && !entry.parentGroupId && !entry.connectionId
        ) ?? (await store.createProjectGroup(groupName, LOCAL_EXECUTION_HOST_ID))
    if (!group) {
      return null
    }
    const created = await store.createFolderWorkspace(
      { projectGroupId: group.id, name: title, folderPath: folder },
      { runtimeEnvironmentId: null }
    )
    workspace = created?.folderWorkspace
  }
  return workspace?.id ?? null
}

async function createTaskWorkspace(taskId: string, title: string): Promise<string | null> {
  const root = useAppStore.getState().settings?.workspaceDir
  if (!root) {
    return null
  }
  const sampleFolder = isInaxTask(taskId) ? INAX_TASK_FOLDER : SAMPLE_TASK_FOLDER
  const workspaceId = await ensureSampleFolderWorkspace({
    sampleFolder,
    // Each task has a folder of its own, so two tasks of one title never share a workspace or a chat.
    name: ownTaskFolderName(
      useHomeBoardStore.getState().loops,
      taskId,
      title,
      `${root}${pathSeparator(root)}${sampleFolder}`
    ),
    title,
    groupName: translate('appRail.work', 'Work')
  })
  if (!workspaceId) {
    return null
  }
  const workspace = selectFolderWorkspaces(useAppStore.getState()).find(
    (entry) => entry.id === workspaceId
  )
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    return loop
      ? {
          loops: {
            ...state.loops,
            [taskId]: { ...loop, folder: workspace?.folderPath ?? loop.folder, workspaceId }
          }
        }
      : state
  })
  return workspaceId
}

// A task's row in the sidebar opens the task's conversation, never its folder with a terminal.
onSidebarFolderOpen((folderWorkspaceId) => {
  const taskId = taskIdOfWorkspace(
    useHomeBoardStore.getState().loops,
    folderWorkspaceKey(folderWorkspaceId)
  )
  if (taskId) {
    void openTaskWorkspace(taskId)
  }
  return taskId !== null
})

/** A workspace per task, in a folder under the work folder location, made without asking. */
export function ensureTaskWorkspace(taskId: string, title: string): Promise<string | null> {
  const known = ownTaskWorkspaceId(useHomeBoardStore.getState().loops, taskId)
  if (known) {
    return Promise.resolve(known)
  }
  let pending = creating.get(taskId)
  if (!pending) {
    pending = createTaskWorkspace(taskId, title)
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error))
        return null
      })
      .finally(() => creating.delete(taskId))
    creating.set(taskId, pending)
  }
  return pending
}

/**
 * Opens a started task's workspace on its conversation, with the task in the right sidebar. False when the
 * task has no workspace: it then opens beside the board.
 */
export async function openTaskWorkspace(taskId: string): Promise<boolean> {
  const workspaceId =
    ownTaskWorkspaceId(useHomeBoardStore.getState().loops, taskId) ??
    (await creating.get(taskId)) ??
    null
  if (!workspaceId) {
    return false
  }
  const outcome = activateAndRevealFolderWorkspaceWithOutcome(workspaceId, {
    // The conversation is the workspace's surface: no terminal is made for it.
    providesInitialSurface: true
  })
  if ('refused' in outcome) {
    return false
  }
  const state = useAppStore.getState()
  // The conversation carries the workspace's name, which is the task's title.
  const label = selectFolderWorkspaces(state).find((entry) => entry.id === workspaceId)?.name ?? ''
  openRoomTab(folderWorkspaceKey(workspaceId), LOCAL_EXECUTION_HOST_ID, taskRoomId(taskId), label)
  // The keys go to the conversation: the row or the button that opened it keeps the focus it was clicked
  // with, and the composer does not take focus from a control.
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
  requestNativeChatComposerFocus(workTaskChatId(taskId))
  state.setRightSidebarTab('bot-activity')
  state.setRightSidebarOpen(true)
  return true
}

// Files Orca shows only as "cannot display": they go to the app this OS registers for them.

/**
 * A file an agent wrote into a task's or a meeting's folder, opened as the folder's 파일 tab opens it: in the folder's
 * workspace, the preview tab beside the 파일 tab. An office file opens with the system app instead.
 */
export function openFolderWorkspaceFile(filePath: string): void {
  if (SYSTEM_APP_FILE.test(filePath)) {
    void window.api.shell.openFilePath(filePath, LOCAL_EXECUTION_HOST_ID)
    return
  }
  const state = useAppStore.getState()
  const workspace = selectFolderWorkspaces(state)
    .filter(
      (entry) =>
        !entry.connectionId &&
        filePath.startsWith(`${entry.folderPath}${pathSeparator(entry.folderPath)}`)
    )
    .sort((a, b) => b.folderPath.length - a.folderPath.length)[0]
  if (!workspace) {
    void window.api.shell.openFilePath(filePath, LOCAL_EXECUTION_HOST_ID)
    return
  }
  const outcome = activateAndRevealFolderWorkspaceWithOutcome(workspace.id, {
    providesInitialSurface: true
  })
  if ('refused' in outcome) {
    return
  }
  state.openFile(
    {
      filePath,
      relativePath: filePath.slice(workspace.folderPath.length + 1),
      worktreeId: folderWorkspaceKey(workspace.id),
      runtimeEnvironmentId: null,
      language: detectLanguage(filePath),
      mode: 'edit'
    },
    { preview: true }
  )
  state.setRightSidebarTab('explorer')
  state.setRightSidebarOpen(true)
}

/** The same for a file link, for a transcript with no folder of its own (a task item's). */
export const openFolderWorkspaceFileLink = nativeChatOpenFileLinkClick(openFolderWorkspaceFile)

export function useTaskIdOfWorkspace(workspaceKey: string | null): string | null {
  return useHomeBoardStore((state) => taskIdOfWorkspace(state.loops, workspaceKey))
}

/** Whether the task's agent waits on my answer now: the count on the sidebar's task tab. */
export function useTaskAsksMe(taskId: string | null): boolean {
  const loop = useHomeBoardStore((state) => (taskId ? state.loops[taskId] : undefined))
  const askAt = loop && !loop.answer && !loop.chatOnly ? homeLoopQuestionAt(loop) : null
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    // A live loop's question has no time until it is written.
    if (askAt === null || !Number.isFinite(askAt)) {
      setAsked(false)
      return
    }
    const timer = setTimeout(() => setAsked(true), Math.max(0, askAt - Date.now()))
    return () => clearTimeout(timer)
  }, [askAt])
  return asked && askAt !== null
}
