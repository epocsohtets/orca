import { mkdir, stat, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import PostalMime from 'postal-mime'
import MsgReader from '@kenjiuno/msgreader'
import type { DroppedFile, DroppedMailSummary } from '../../shared/mail/mail-types'

type ReadMail = {
  subject: string
  sender: string | null
  /** When it was sent, as the mail says it; and its body as plain text. */
  date: string | null
  text: string
  attachments: { name: string; bytes: Uint8Array }[]
}

function isMailFile(name: string): 'eml' | 'msg' | null {
  const ext = extname(name).toLowerCase()
  return ext === '.eml' ? 'eml' : ext === '.msg' ? 'msg' : null
}

async function readEml(bytes: Uint8Array): Promise<ReadMail> {
  const mail = await PostalMime.parse(bytes)
  const from = mail.from && !mail.from.group ? mail.from : null
  return {
    subject: mail.subject?.trim() ?? '',
    sender: from ? from.name || from.address || null : null,
    date: mail.date ?? null,
    text: mail.text?.trim() || (mail.html ?? '').replace(/<[^>]+>/g, ' ').trim(),
    attachments: mail.attachments
      .filter((attachment) => attachment.disposition !== 'inline' || attachment.filename)
      .map((attachment, index) => ({
        name: attachment.filename || `attachment-${index + 1}`,
        bytes:
          typeof attachment.content === 'string'
            ? Buffer.from(attachment.content, 'base64')
            : new Uint8Array(attachment.content)
      }))
  }
}

function readMsg(bytes: Uint8Array): ReadMail {
  const reader = new MsgReader(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength))
  const data = reader.getFileData()
  return {
    subject: data.subject?.trim() ?? '',
    sender: data.senderName || data.senderEmail || null,
    date: data.messageDeliveryTime ?? data.clientSubmitTime ?? null,
    text: data.body?.trim() ?? '',
    attachments: (data.attachments ?? []).flatMap((entry) => {
      const attachment = reader.getAttachment(entry)
      return attachment.fileName ? [{ name: attachment.fileName, bytes: attachment.content }] : []
    })
  }
}

/** A mail file as a mail, or null: a file that does not read as one stays a plain file. */
async function readMail(file: DroppedFile): Promise<ReadMail | null> {
  const kind = isMailFile(file.name)
  if (!kind) {
    return null
  }
  try {
    const mail = kind === 'eml' ? await readEml(file.bytes) : readMsg(file.bytes)
    return mail.subject || mail.sender || mail.attachments.length > 0 ? mail : null
  } catch {
    return null
  }
}

function withoutExtension(name: string): string {
  const ext = extname(name)
  return ext ? name.slice(0, -ext.length) : name
}

/** A mail file as the task's agent reads it: who sent it, when, its subject and its words. Null for any other file. */
export async function mailFileText(name: string, bytes: Uint8Array): Promise<string | null> {
  const mail = await readMail({ name, bytes })
  if (!mail) {
    return null
  }
  const sent = mail.date ? new Date(mail.date) : null
  return [
    `보낸 사람: ${mail.sender ?? '알 수 없음'}`,
    ...(sent && Number.isFinite(sent.getTime())
      ? [`받은 시각: ${sent.toLocaleString('ko-KR', { dateStyle: 'full', timeStyle: 'short' })}`]
      : []),
    `제목: ${mail.subject}`,
    ...(mail.attachments.length > 0
      ? [`첨부: ${mail.attachments.map((attachment) => attachment.name).join(', ')}`]
      : []),
    '',
    mail.text
  ].join('\n')
}

/** The new task's title and sender: the first mail's subject, or the first file's name. */
export async function summarizeDrop(files: readonly DroppedFile[]): Promise<DroppedMailSummary> {
  for (const file of files) {
    const mail = await readMail(file)
    if (mail) {
      return { title: mail.subject || withoutExtension(file.name), sender: mail.sender }
    }
  }
  return { title: withoutExtension(files[0]?.name ?? '').trim(), sender: null }
}

/** A name every file system takes: no path separators, reserved characters or control characters. */
export function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]|\p{Cc}/gu, ' ').trim() || 'file'
}

async function freePath(folder: string, name: string): Promise<string> {
  const ext = extname(name)
  const base = withoutExtension(name)
  for (let n = 1; ; n++) {
    const candidate = join(folder, n === 1 ? name : `${base} (${n})${ext}`)
    if (!(await stat(candidate).catch(() => null))) {
      return candidate
    }
  }
}

/** Writes the dropped files and every mail's attachments into the folder; never overwrites. Returns the paths. */
export async function saveDrop(folder: string, files: readonly DroppedFile[]): Promise<string[]> {
  await mkdir(folder, { recursive: true })
  const written: string[] = []
  const put = async (name: string, bytes: Uint8Array): Promise<void> => {
    const path = await freePath(folder, safeFileName(name))
    await writeFile(path, bytes, { flag: 'wx' })
    written.push(path)
  }
  for (const file of files) {
    const mail = await readMail(file)
    for (const attachment of mail?.attachments ?? []) {
      await put(attachment.name, attachment.bytes)
    }
    await put(file.name, file.bytes)
  }
  return written
}
