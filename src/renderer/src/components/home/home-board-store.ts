import { create } from 'zustand'
import { EMPTY_HOME_BOARD_STATE, type HomeBoardState } from './home-board'
import { HOME_SAMPLE_SCRIPT_TASK_IDS, type HomeTaskLoop } from './home-task-loop'

const STORAGE_KEY = 'orca.poc.home-board.v3'

function readSaved(): HomeBoardState {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') {
      return EMPTY_HOME_BOARD_STATE
    }
    const state: HomeBoardState = { ...EMPTY_HOME_BOARD_STATE, ...saved }
    // A conversation whose words came from the templates this build no longer has starts over.
    const kept = ([id, loop]: [string, HomeTaskLoop]): boolean =>
      Boolean(loop.live || loop.chatOnly) || HOME_SAMPLE_SCRIPT_TASK_IDS.includes(id)
    return { ...state, loops: Object.fromEntries(Object.entries(state.loops).filter(kept)) }
  } catch {
    return EMPTY_HOME_BOARD_STATE
  }
}

// shortcut: the mock board lives in this window's localStorage so it survives a reload; move it to the inAX
// backend when tasks, answers and the day record have one.
export const useHomeBoardStore = create<HomeBoardState>(() => readSaved())

useHomeBoardStore.subscribe((state) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // A full or blocked store only costs the mock its memory.
  }
})

export function resetHomeBoard(): void {
  useHomeBoardStore.setState(EMPTY_HOME_BOARD_STATE)
}
