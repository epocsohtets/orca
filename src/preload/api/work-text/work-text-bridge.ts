import { ipcRenderer, type IpcRendererEvent } from 'electron'
import type {
  WorkTextRequest,
  WorkTextResult,
  WorkTextValue
} from '../../../shared/task-agent/work-text-types'
import type { PreloadApi } from '../../api-types'

export type WorkTextApi = {
  /** Asks the user's Claude for one text; `onText` gets the raw reply so far while it is written. */
  write: <R extends WorkTextRequest>(
    request: R,
    onText?: (soFar: string) => void
  ) => Promise<WorkTextResult<WorkTextValue[R['kind']]>>
}

let nextRequest = 0

export const workTextApi = {
  write: async (request, onText) => {
    const requestId = `work-text-${(nextRequest += 1)}`
    const listener = (_event: IpcRendererEvent, id: unknown, soFar: string): void => {
      if (id === requestId) {
        onText?.(soFar)
      }
    }
    ipcRenderer.on('workText:progress', listener)
    try {
      return await ipcRenderer.invoke('workText:write', request, requestId)
    } finally {
      ipcRenderer.removeListener('workText:progress', listener)
    }
  }
} satisfies PreloadApi['workText']
