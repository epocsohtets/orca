import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'

type ViewFacts = {
  activeView: string
  activeWorktreeId: string | null
  workspaceSessionReady: boolean
}

function folderInView(state: ViewFacts): string | null {
  if (state.activeView !== 'terminal' || !state.workspaceSessionReady || !state.activeWorktreeId) {
    return null
  }
  const scope = parseWorkspaceKey(state.activeWorktreeId)
  return scope?.type === 'folder' ? scope.folderWorkspaceId : null
}

/**
 * The folder workspace that came into view with this change: at the start of the app, on the way back from a
 * page, or when another workspace is chosen. Null while the one in view stays in view, whatever tab is chosen in it.
 */
export function folderWorkspaceComingIntoView(before: ViewFacts, now: ViewFacts): string | null {
  const shown = folderInView(now)
  return shown !== null && shown !== folderInView(before) ? shown : null
}

let ownTab = 0

/** The person chose what to see in the workspace (a document's link): its page does not take the front from it. */
export function showingOwnTab<T>(run: () => T): T {
  ownTab += 1
  try {
    return run()
  } finally {
    ownTab -= 1
  }
}

/**
 * A folder workspace that stands for a task or a meeting shows that task's chat (the meeting's page) every time
 * it comes into view, not the tab it was left on: a document left in front would take what the person types.
 */
export function openFolderPagesOnView(
  store: {
    getState: () => ViewFacts
    subscribe: (on: (now: ViewFacts, before: ViewFacts) => void) => unknown
  },
  open: (folderWorkspaceId: string) => boolean
): void {
  let opening = false
  const see = (now: ViewFacts, before: ViewFacts): void => {
    const came = folderWorkspaceComingIntoView(before, now)
    if (came === null || opening || ownTab > 0) {
      return
    }
    opening = true
    try {
      open(came)
    } finally {
      opening = false
    }
  }
  store.subscribe(see)
  // The app can be ready before this is read: the workspace in view then is seen now.
  see(store.getState(), { activeView: '', activeWorktreeId: null, workspaceSessionReady: false })
}
