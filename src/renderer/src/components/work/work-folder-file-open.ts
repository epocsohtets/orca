import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { activateAndRevealFolderWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { showingOwnTab } from '@/lib/workspace/activation/folder-workspace-in-view'
import { nativeChatOpenFileLinkClick } from '@/components/native-chat/links/actions/native-chat-open-file-link-click'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { SYSTEM_APP_FILE } from '@/lib/office-file-system-app'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

const pathSeparator = (root: string): string => (root.includes('\\') ? '\\' : '/')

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
  // The person chose the document: the task's chat or the meeting's page does not take the front from it.
  showingOwnTab(() => openFileInWorkspace(workspace, filePath))
}

function openFileInWorkspace(
  workspace: { id: string; folderPath: string },
  filePath: string
): void {
  const state = useAppStore.getState()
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
