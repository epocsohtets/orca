import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { mailFileText } from '../mail/dropped-mail'
import { readWorkbook } from './xlsx-workbook'

/** A file as the model reads it: its name, and its content when this app can read the kind. */
export type WorkTextMaterial = { name: string; text: string | null }

const TEXT_KINDS = new Set(['.txt', '.md', '.csv', '.tsv'])
// A task made from a mail keeps the mail in its folder: its words are the request.
const MAIL_KINDS = new Set(['.eml', '.msg'])
const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_FILE_CHARS = 20_000
const MAX_FILES = 12

/** Cut text says so, with how much is left out: the model must not take a part for the whole. */
function bounded(text: string): string {
  return text.length <= MAX_FILE_CHARS
    ? text
    : `${text.slice(0, MAX_FILE_CHARS)}\n(이 파일은 길어서 앞의 ${MAX_FILE_CHARS}자만 실었습니다. 전체는 ${text.length}자입니다.)`
}

/** A workbook as tab-separated rows under each sheet's name. */
export function workbookText(bytes: Uint8Array): string {
  return readWorkbook(bytes)
    .map(
      (sheet) =>
        `[시트: ${sheet.name}]\n${sheet.rows.map((row) => row.map((cell) => cell ?? '').join('\t')).join('\n')}`
    )
    .join('\n\n')
}

export async function readWorkTextMaterial(path: string): Promise<WorkTextMaterial> {
  const name = basename(path)
  const kind = extname(name).toLowerCase()
  try {
    const known = kind === '.xlsx' || TEXT_KINDS.has(kind) || MAIL_KINDS.has(kind)
    if ((await stat(path)).size > MAX_FILE_BYTES || !known) {
      return { name, text: null }
    }
    const bytes = await readFile(path)
    if (MAIL_KINDS.has(kind)) {
      const mail = await mailFileText(name, bytes)
      return { name, text: mail === null ? null : bounded(mail) }
    }
    return { name, text: bounded(kind === '.xlsx' ? workbookText(bytes) : bytes.toString('utf8')) }
  } catch {
    return { name, text: null }
  }
}

/** The files at the top of a task's folder, without `except` (the document being written). */
export async function readFolderMaterials(
  folder: string | null,
  except: readonly string[] = []
): Promise<WorkTextMaterial[]> {
  if (!folder) {
    return []
  }
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  const names = entries
    .filter((entry) => entry.isFile() && !/^[.~]/.test(entry.name) && !except.includes(entry.name))
    .map((entry) => entry.name)
    .sort()
    .slice(0, MAX_FILES)
  return Promise.all(names.map((name) => readWorkTextMaterial(join(folder, name))))
}

export function materialsBlock(tag: string, materials: readonly WorkTextMaterial[]): string {
  if (materials.length === 0) {
    return `<${tag}>\n(없음)\n</${tag}>`
  }
  return `<${tag}>\n${materials
    .map((material) =>
      material.text === null
        ? `<파일 이름="${material.name}">(내용을 읽을 수 없는 종류입니다. 이름만 압니다.)</파일>`
        : `<파일 이름="${material.name}">\n${material.text}\n</파일>`
    )
    .join('\n')}\n</${tag}>`
}
