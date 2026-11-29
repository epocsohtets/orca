import { ipcRenderer } from 'electron'
import type {
  DroppedFile,
  DroppedMailSummary,
  MailDraft,
  MailDraftOpened
} from '../../../shared/mail/mail-types'
import type { PreloadApi } from '../../api-types'

export type MailApi = {
  summarizeDrop: (files: DroppedFile[]) => Promise<DroppedMailSummary>
  saveDrop: (folder: string, files: DroppedFile[]) => Promise<string[]>
  openDraft: (draft: MailDraft) => Promise<MailDraftOpened>
}

export const mailApi = {
  summarizeDrop: (files) => ipcRenderer.invoke('mail:summarizeDrop', files),
  saveDrop: (folder, files) => ipcRenderer.invoke('mail:saveDrop', folder, files),
  openDraft: (draft) => ipcRenderer.invoke('mail:openDraft', draft)
} satisfies PreloadApi['mail']
