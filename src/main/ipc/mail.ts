import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { app, ipcMain, shell } from 'electron'
import { runProcess } from '@orca/process-host'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { safeFileName, saveDrop, summarizeDrop } from '../mail/dropped-mail'
import { buildDraftEml, buildMailtoUrl } from '../mail/draft-eml'
import type {
  DroppedFile,
  DroppedMailSummary,
  MailDraft,
  MailDraftOpened
} from '../../shared/mail/mail-types'

function droppedFiles(value: unknown): DroppedFile[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.flatMap((entry: unknown) =>
    entry &&
    typeof entry === 'object' &&
    'name' in entry &&
    typeof entry.name === 'string' &&
    'bytes' in entry &&
    entry.bytes instanceof Uint8Array
      ? [{ name: entry.name, bytes: entry.bytes }]
      : []
  )
}

async function openDraft(draft: MailDraft): Promise<MailDraftOpened> {
  const folder = join(app.getPath('temp'), 'orca-mail', String(Date.now()))
  await mkdir(folder, { recursive: true })
  let attachment: { name: string; path: string; bytes: Uint8Array } | null = null
  if (draft.attachment) {
    if ('path' in draft.attachment) {
      attachment = { ...draft.attachment, bytes: await readFile(draft.attachment.path) }
    } else {
      // A text attachment becomes a file, so the mailto: fallback can show it in Finder too.
      const path = join(folder, safeFileName(draft.attachment.name))
      const bytes = Buffer.from(draft.attachment.text)
      await writeFile(path, bytes)
      attachment = { name: draft.attachment.name, path, bytes }
    }
  }
  const eml = join(folder, `${safeFileName(draft.subject)}.eml`)
  await writeFile(eml, buildDraftEml({ ...draft, attachment }))
  try {
    if (process.platform === 'darwin') {
      const opened = await runProcess({
        program: '/usr/bin/open',
        args: ['-a', 'Microsoft Outlook', eml],
        timeoutMs: 15_000
      })
      if (opened.code === 0) {
        return { via: 'outlook' }
      }
    }
    // Outlook for Windows opens an X-Unsent .eml as a new message; elsewhere the default app may not.
    if (process.platform === 'win32' && (await shell.openPath(eml)) === '') {
      return { via: 'outlook' }
    }
  } catch {
    // Outlook is not installed or would not open it: the mailto: link below.
  }
  try {
    await shell.openExternal(buildMailtoUrl(draft))
    if (attachment) {
      shell.showItemInFolder(attachment.path)
    }
    return { via: 'mailto' }
  } catch (error) {
    return { via: 'none', message: error instanceof Error ? error.message : String(error) }
  }
}

export function registerMailHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('mail:summarizeDrop', (_event, files: unknown): Promise<DroppedMailSummary> =>
    summarizeDrop(droppedFiles(files))
  )

  ipc.handle('mail:saveDrop', (_event, folder: unknown, files: unknown): Promise<string[]> => {
    if (typeof folder !== 'string' || !isAbsolute(folder)) {
      throw new Error('mail:saveDrop needs an absolute folder')
    }
    return saveDrop(folder, droppedFiles(files))
  })

  ipc.handle('mail:openDraft', (_event, draft: MailDraft): Promise<MailDraftOpened> =>
    openDraft(draft)
  )
}
