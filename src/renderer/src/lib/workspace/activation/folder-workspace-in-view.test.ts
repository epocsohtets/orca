import { describe, expect, it, vi } from 'vitest'
import {
  folderWorkspaceComingIntoView,
  openFolderPagesOnView,
  showingOwnTab
} from './folder-workspace-in-view'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'

const task = folderWorkspaceKey('fw-task')
const view = (activeView: string, activeWorktreeId: string | null, ready = true) => ({
  activeView,
  activeWorktreeId,
  workspaceSessionReady: ready
})

describe('folderWorkspaceComingIntoView', () => {
  it('is the folder workspace restored at the start of the app', () => {
    expect(
      folderWorkspaceComingIntoView(view('terminal', task, false), view('terminal', task))
    ).toBe('fw-task')
  })
  it('is the folder workspace shown again from a page: the rail button, a closed board', () => {
    expect(folderWorkspaceComingIntoView(view('home', task), view('terminal', task))).toBe(
      'fw-task'
    )
    expect(folderWorkspaceComingIntoView(view('tasks', task), view('terminal', task))).toBe(
      'fw-task'
    )
  })
  it('is the folder workspace chosen in place of another', () => {
    expect(
      folderWorkspaceComingIntoView(view('terminal', 'repo::/wt'), view('terminal', task))
    ).toBe('fw-task')
  })
  it('is none while the workspace stays in view, a page is in front, or the workspace is a worktree', () => {
    expect(folderWorkspaceComingIntoView(view('terminal', task), view('terminal', task))).toBeNull()
    expect(folderWorkspaceComingIntoView(view('terminal', task), view('home', task))).toBeNull()
    expect(
      folderWorkspaceComingIntoView(view('home', 'repo::/wt'), view('terminal', 'repo::/wt'))
    ).toBeNull()
  })
})

describe('openFolderPagesOnView', () => {
  const storeOf = (first: ReturnType<typeof view>) => {
    let state = first
    let seen: (now: typeof state, before: typeof state) => void = () => undefined
    return {
      getState: () => state,
      subscribe: (on: typeof seen) => {
        seen = on
      },
      set: (next: typeof state) => {
        const before = state
        state = next
        seen(next, before)
      }
    }
  }

  it('opens the page of the workspace already in view, and again each time it comes back', () => {
    const store = storeOf(view('terminal', task))
    const open = vi.fn(() => true)
    openFolderPagesOnView(store, open)
    expect(open).toHaveBeenCalledTimes(1)
    store.set(view('home', task))
    store.set(view('terminal', task))
    expect(open).toHaveBeenCalledTimes(2)
    expect(open).toHaveBeenLastCalledWith('fw-task')
  })

  it('leaves the front to a document the person opened', () => {
    const store = storeOf(view('home', task))
    const open = vi.fn(() => true)
    openFolderPagesOnView(store, open)
    showingOwnTab(() => store.set(view('terminal', task)))
    expect(open).not.toHaveBeenCalled()
  })
})
