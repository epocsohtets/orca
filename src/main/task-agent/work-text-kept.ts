import { createHash } from 'node:crypto'
import { join } from 'node:path'
import type { WorkTextResult } from '../../shared/task-agent/work-text-types'
import { readJsonFile, writeJsonFileDurably } from '../inax/durable-json-file'

/**
 * A text written once for `key` (a meeting's minutes): kept on disk before it is handed back, so a window that
 * lost it (a crash before its own state was saved) gets the same text again, never a second writing. A failed
 * writing keeps nothing and is tried again.
 */
export async function keptWorkText<T>(
  directory: string,
  key: string,
  write: () => Promise<WorkTextResult<T>>
): Promise<WorkTextResult<T>> {
  const path = join(
    directory,
    `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.json`
  )
  const kept = await readJsonFile<WorkTextResult<T>>(path)
  if (kept?.ok) {
    return kept
  }
  const written = await write()
  if (written.ok) {
    await writeJsonFileDurably(path, written)
  }
  return written
}
