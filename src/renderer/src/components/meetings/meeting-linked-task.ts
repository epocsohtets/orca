import { useHomeBoardStore } from '@/components/home/home-board-store'
import { homeTaskResultFile } from '@/components/home/home-task-demo-scripts'
import { useInaxStore } from '@/lib/inax/inax-store'
import type { InaxTask } from '../../../../shared/inax/inax-types'
import type { Meeting } from './meeting-types'

const norm = (text: string): string => text.replace(/\s+/g, '')

/**
 * The inAX task a meeting is about: the one it was made from, or else the one it is titled after
 * (「사내 위키 목차 개편 협의」 is about 「사내 위키 목차 개편」; of several, the longest title).
 */
export function meetingLinkedTask(meeting: Pick<Meeting, 'title' | 'task'>): InaxTask | null {
  const tasks = useInaxStore.getState().tasks ?? []
  const made = tasks.find((task) => task.id === meeting.task?.id)
  if (made) {
    return made
  }
  const title = norm(meeting.title)
  return (
    tasks
      .filter((task) => norm(task.title).length >= 4 && title.includes(norm(task.title)))
      .toSorted((a, b) => b.title.length - a.title.length)[0] ?? null
  )
}

const inFolder = (folder: string, name: string): string =>
  `${folder}${folder.includes('\\') ? '\\' : '/'}${name}`

/** The names of the files in a task's folder; none for a task with no folder yet. */
export async function taskFolderFiles(taskId: string): Promise<string[]> {
  const folder = useHomeBoardStore.getState().loops[taskId]?.folder
  const entries = folder ? await window.api.fs.readDir({ dirPath: folder }).catch(() => []) : []
  return entries
    .filter((entry) => !entry.isDirectory && !/^[.~]/.test(entry.name))
    .map((entry) => entry.name)
}

/** A task's result document as its agent last wrote or revised it; null when it has none yet. */
export async function taskResultDocument(
  task: Pick<InaxTask, 'id' | 'title'>
): Promise<{ name: string; text: string } | null> {
  const folder = useHomeBoardStore.getState().loops[task.id]?.folder
  const name = homeTaskResultFile(task.title)
  if (!folder) {
    return null
  }
  const read = await window.api.fs.readFile({ filePath: inFolder(folder, name) }).catch(() => null)
  return read && !read.isBinary && read.content.trim()
    ? { name, text: read.content.slice(0, 20_000) }
    : null
}
