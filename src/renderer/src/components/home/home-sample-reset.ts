import { resetMeetingsSample } from '@/components/meetings/meetings-store'
import { MEETING_FOLDER } from '@/components/meetings/meeting-report'
import { scopeMeetingsToInax } from '@/components/meetings/meetings-inax-scope'
import { useInaxStore } from '@/lib/inax/inax-store'
import {
  removeInaxTaskWorkspaces,
  removeSampleTaskWorkspaces,
  removeWorkFolderWorkspaces
} from '@/components/work/work-task-workspace'
import { useAppStore } from '@/store'
import { resetHomeBoard } from './home-board-store'
import { resetHomeTaskItems } from './home-task-items-host'
import { nextHomeItemGeneration } from './home-task-item-model'

/** "Start over": the whole sample as it first was: the board, the meetings, and the folders its tasks made. */
export function resetSample(): void {
  resetSampleState()
  void removeSampleTaskWorkspaces()
}

function resetSampleState(): void {
  resetHomeTaskItems()
  nextHomeItemGeneration()
  resetHomeBoard()
  resetMeetingsSample()
  // Signed in, the sample's meetings and its day go again at once ('unknown' waits for the sign-in's own scope).
  const { connection } = useInaxStore.getState()
  if (connection !== 'unknown') {
    scopeMeetingsToInax(connection === 'signedIn')
  }
}

/**
 * The start after `pnpm demo:reset`: the sample start-over, plus inAX tasks' folders and meetings' folders with
 * their workspaces (task chats live in those). The inAX sign-in and settings stay.
 */
export async function resetDemoIfRequested(): Promise<void> {
  if (!(await window.api.inax?.takeDemoReset().catch(() => false))) {
    return
  }
  // The folders hang off the work folder location; a workspace can be deleted once the session is restored.
  await new Promise<void>((resolve) => {
    const ready = (): boolean => {
      const state = useAppStore.getState()
      return state.settings !== null && state.workspaceSessionReady
    }
    if (ready()) {
      resolve()
      return
    }
    const stop = useAppStore.subscribe(() => {
      if (ready()) {
        stop()
        resolve()
      }
    })
  })
  resetSampleState()
  // One after the other: each refreshes the workspace list it deletes from.
  await removeSampleTaskWorkspaces()
  await removeInaxTaskWorkspaces()
  await removeWorkFolderWorkspaces(MEETING_FOLDER)
  console.info('[poc-demo-reset] done')
}
