import { useRef, useState, type DragEvent as ReactDragEvent } from 'react'
import { toast } from 'sonner'
import { useOsFileDropOwner } from '@/lib/files/drop/use-os-file-drop-owner'
import { hasOsFileDragTypes } from '@/lib/files/drop/os-file-drop-cancellation-guard'
import { inaxErrorText, useInaxStore } from '@/lib/inax/inax-store'
import type { DroppedFile } from '../../../../shared/mail/mail-types'
import { useHomeBoardStore } from './home-board-store'
import { ensureHomeTaskChat } from './home-board-actions'

async function readDropped(files: readonly File[]): Promise<DroppedFile[]> {
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer())
    }))
  )
}

/**
 * One drop is one new 업무, made at once: titled by the mail's subject (or the file's name), on inAX when I am
 * signed in to it. The files, and every mail's attachments, go into the task's folder. Returns the task's id.
 */
export async function createTaskFromDrop(files: readonly File[]): Promise<string | null> {
  const dropped = await readDropped(files)
  if (dropped.length === 0) {
    return null
  }
  const { title, sender, due } = await window.api.mail.summarizeDrop(dropped)
  let task: { id: string; title: string }
  if (useInaxStore.getState().connection === 'signedIn') {
    // The mail's body stays on this Mac: no description, assignee or share.
    // The deadline the mail itself states is the task's due date.
    const result = await window.api.inax.createTask({
      title,
      dueDate: due ?? null,
      description: ''
    })
    // Null only for a create made once for a key, which this is not.
    const made = result.ok ? result.value : null
    if (!result.ok || !made) {
      if (!result.ok) {
        toast.error(inaxErrorText(result.error))
      }
      return null
    }
    task = made
    useInaxStore.setState((state) => ({ tasks: [made, ...(state.tasks ?? [])] }))
  } else {
    task = { id: `added-${Date.now()}`, title }
    useHomeBoardStore.setState((state) => ({ addedTasks: [...state.addedTasks, task] }))
  }
  useHomeBoardStore.setState((state) => ({
    dropped: { ...state.dropped, [task.id]: { from: sender, at: Date.now() } }
  }))
  await ensureHomeTaskChat(task.id, task.title)
  const folder = useHomeBoardStore.getState().loops[task.id]?.folder
  if (folder) {
    await window.api.mail.saveDrop(folder, dropped)
  }
  return task.id
}

/** Home's 내 업무 takes a dropped mail or file; `over` lights the card while files are held above it. */
export function useHomeMailDrop(onCreated: (taskId: string) => void): {
  ref: (root: HTMLElement | null) => void
  over: boolean
  handlers: {
    onDragEnter: (event: ReactDragEvent) => void
    onDragLeave: () => void
  }
} {
  const rootRef = useRef<HTMLElement | null>(null)
  const depth = useRef(0)
  const [over, setOver] = useState(false)
  const ref = useOsFileDropOwner(rootRef, {
    kind: 'files',
    onFiles: (files) => {
      // The owner stops the drop event, so the card's own handlers never see it.
      depth.current = 0
      setOver(false)
      void createTaskFromDrop(files)
        .then((taskId) => taskId && onCreated(taskId))
        .catch((error: unknown) =>
          toast.error(error instanceof Error ? error.message : String(error))
        )
    }
  })
  return {
    ref,
    over,
    handlers: {
      onDragEnter: (event) => {
        if (hasOsFileDragTypes(event.dataTransfer.types)) {
          depth.current += 1
          setOver(true)
        }
      },
      onDragLeave: () => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) {
          setOver(false)
        }
      }
    }
  }
}
