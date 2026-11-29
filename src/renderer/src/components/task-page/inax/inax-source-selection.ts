import { create } from 'zustand'
import { useAppStore } from '@/store'
import { worksWithoutCode } from '../../../../../shared/settings/work-styles'
import { useHomeBoardStore } from '@/components/home/home-board-store'
import type { HomeTaskTab } from '@/components/home/home-board'
import { useMeetings } from '@/components/meetings/meetings-store'
import { isViewingAsMe } from '@/components/meetings/meeting-people'
import { openTaskWorkspace } from '@/components/work/work-task-workspace'
import { useWorkTeamView } from '@/components/work/work-team-view'
import { useInaxStore } from '@/lib/inax/inax-store'
import { useInaxMockAccount } from '@/lib/inax-mock-account'

type InaxSourceSelection = {
  /** Null until the person picks a source; until then inAX is first when signed in to it, or without code. */
  selected: boolean | null
  /** The task whose conversation is open; null shows the board. */
  taskId: string | null
  /** One of Home's tabs the board is narrowed to, from its 「모두 보기 N」; null shows every task. */
  list: HomeTaskTab | null
}

const STORAGE_KEY = 'orca.poc.inax-source-selection'
const EMPTY: InaxSourceSelection = { selected: null, taskId: null, list: null }

function readSaved(): InaxSourceSelection {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return saved && typeof saved === 'object' ? { ...EMPTY, ...saved, list: null } : EMPTY
  } catch {
    return EMPTY
  }
}

// shortcut: inAX is not a TaskProvider, so its selection lives in this window's localStorage; make it a
// TaskProvider with a persisted default source when it gets a backend.
export const useInaxSourceSelection = create<InaxSourceSelection>(() => readSaved())

useInaxSourceSelection.subscribe(({ list: _list, ...state }) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // A blocked store only costs the mock its memory.
  }
})

/** Whether Tasks shows inAX: the person's own pick, else inAX first when signed in to it or working without code. */
export function useInaxSelected(): boolean {
  const selected = useInaxSourceSelection((state) => state.selected)
  const withoutCode = useAppStore((s) => worksWithoutCode(s.settings))
  const signedIn = useInaxStore((state) => state.connection === 'signedIn')
  const mockSignedIn = useInaxMockAccount((state) => state.signedIn)
  return selected ?? (signedIn || mockSignedIn || withoutCode)
}

function openOnBoard(taskId: string | null, list: HomeTaskTab | null = null): void {
  useInaxSourceSelection.setState({ selected: true, taskId, list })
  useAppStore.getState().openTaskPage()
}

/** Opens my board narrowed to one of Home's tabs: the tasks its 「모두 보기 N」 counts. */
export function openInaxTaskList(list: HomeTaskTab): void {
  useWorkTeamView.setState({ scope: 'mine' })
  openOnBoard(null, list)
}

/** Opens a task: its workspace when I started it with an agent, else the board with the task beside it. */
export function openInaxTask(taskId: string | null): void {
  const mine = isViewingAsMe(useMeetings.getState().viewerId)
  if (!taskId || !mine || !useHomeBoardStore.getState().loops[taskId]) {
    openOnBoard(taskId)
    return
  }
  void openTaskWorkspace(taskId).then((opened) => {
    if (opened) {
      // The board shows no open task behind the workspace.
      useInaxSourceSelection.setState({ taskId: null })
    } else {
      openOnBoard(taskId)
    }
  })
}
