import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'

/** The JSON a file holds; null when there is no such file or it does not parse. */
export async function readJsonFile<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

/** Replaces the file whole, and is on disk when it resolves: a process that ends next still finds it. */
export async function writeJsonFileDurably(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const staged = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    const handle = await open(staged, 'wx', 0o600)
    try {
      await handle.writeFile(JSON.stringify(value), 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await rename(staged, path)
  } catch (error) {
    await rm(staged, { force: true })
    throw error
  }
}
