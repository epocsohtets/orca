import { create } from 'zustand'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { homeMovedToLine } from '@/components/home/home-task-loop-script'
import { inaxStatusToWords } from './inax-status-map'
import type {
  InaxAccount,
  InaxComment,
  InaxError,
  InaxHomeFeed,
  InaxTask
} from '../../../../shared/inax/inax-types'

type InaxState = {
  /** 'unknown' until the main process has said whether a token is stored. */
  connection: 'unknown' | 'signedOut' | 'signedIn'
  account: InaxAccount | null
  /** Why the stored token could not be used, last time it was tried. */
  error: InaxError | null
  /** My tasks as inAX last answered; null before the first answer. */
  tasks: InaxTask[] | null
  comments: Record<string, InaxComment[]>
  /** Calendar, history, notifications and Pola for Home; null before the first answer. */
  feed: InaxHomeFeed | null
  /** inAX web's page for making a personal API token; null until the main process has said. */
  tokenPageUrl: string | null
}

export const useInaxStore = create<InaxState>(() => ({
  connection: 'unknown',
  account: null,
  error: null,
  tasks: null,
  comments: {},
  feed: null,
  tokenPageUrl: null
}))

export function inaxErrorText(error: InaxError): string {
  switch (error.kind) {
    case 'unauthorized':
      return translate('inax.error.unauthorized', 'This token is wrong or has expired.')
    case 'forbidden':
      return translate('inax.error.forbidden', 'This inAX account cannot change this task.')
    case 'offline':
      return translate('inax.error.offline', 'Cannot reach inAX. Check your network.')
    case 'failed':
      return translate('inax.error.failed', 'inAX returned an error. Try again.')
  }
}

/** Whether a task on the board is a real inAX task rather than a sample one. */
export function isInaxTask(taskId: string): boolean {
  return useInaxStore.getState().tasks?.some((task) => task.id === taskId) ?? false
}

export async function refreshInaxConnection(): Promise<void> {
  const connection = await window.api.inax.getConnection()
  useInaxStore.setState({ tokenPageUrl: connection.tokenPageUrl })
  if (!connection.connected) {
    useInaxStore.setState({
      connection: 'signedOut',
      account: null,
      error: null,
      tasks: null,
      feed: null
    })
    return
  }
  useInaxStore.setState({
    connection: 'signedIn',
    account: connection.account,
    error: connection.error ?? null
  })
  if (connection.account) {
    await loadInaxTasks()
  }
}

/** Checks the token with inAX, keeps it, and brings my tasks in. Returns the error to show, if any. */
export async function connectInax(token: string): Promise<InaxError | null> {
  const result = await window.api.inax.connect(token)
  if (!result.ok) {
    return result.error
  }
  useInaxStore.setState({ connection: 'signedIn', account: result.value, error: null })
  await loadInaxTasks()
  return null
}

export async function disconnectInax(): Promise<void> {
  await window.api.inax.disconnect()
  useInaxStore.setState({
    connection: 'signedOut',
    account: null,
    error: null,
    tasks: null,
    comments: {},
    feed: null
  })
}

/** Home's other sections from inAX: read when Home opens, kept for the app session in between. */
export async function loadInaxHomeFeed(): Promise<void> {
  const result = await window.api.inax.homeFeed()
  if (result.ok) {
    useInaxStore.setState((state) => ({
      feed: result.value,
      comments: { ...result.value.comments, ...state.comments }
    }))
  }
}

const pendingWrites = new Set<string>()
/** Each task's writes, counted: a list read while one was made is older than that write. */
const writeCounts = new Map<string, number>()

export async function loadInaxTasks(): Promise<void> {
  const writesBefore = new Map(writeCounts)
  const result = await window.api.inax.listTasks()
  if (!result.ok) {
    useInaxStore.setState({ error: result.error })
    return
  }
  // A write still on its way, or one made while this list was on its way (a long list answers after a quick
  // write), keeps the status I gave it, not the one inAX had when it read the list.
  const shown = useInaxStore.getState().tasks ?? []
  const wroteSince = (id: string): boolean =>
    pendingWrites.has(id) || (writeCounts.get(id) ?? 0) !== (writesBefore.get(id) ?? 0)
  useInaxStore.setState({
    error: null,
    tasks: result.value.map(
      (task) => (wroteSince(task.id) && shown.find((s) => s.id === task.id)) || task
    )
  })
}

function replaceTask(next: InaxTask): void {
  useInaxStore.setState((state) => ({
    // A write's answer may come without the body: the one the list gave stays.
    tasks:
      state.tasks?.map((task) =>
        task.id === next.id ? { ...next, description: next.description ?? task.description } : task
      ) ?? null
  }))
}

/** Moves a task on inAX at once; the card shows the move before inAX answers and goes back if it refuses. */
export async function moveInaxTask(taskId: string, status: string): Promise<boolean> {
  const before = useInaxStore.getState().tasks?.find((task) => task.id === taskId)
  if (!before || before.status === status) {
    return false
  }
  replaceTask({ ...before, status })
  pendingWrites.add(taskId)
  writeCounts.set(taskId, (writeCounts.get(taskId) ?? 0) + 1)
  try {
    const result = await window.api.inax.setStatus(taskId, status)
    if (result.ok) {
      replaceTask(result.value)
      return true
    }
    replaceTask(before)
    toast.error(inaxErrorText(result.error))
    return false
  } finally {
    pendingWrites.delete(taskId)
  }
}

export async function loadInaxComments(taskId: string): Promise<void> {
  const result = await window.api.inax.listComments(taskId)
  if (result.ok) {
    useInaxStore.setState((state) => ({ comments: { ...state.comments, [taskId]: result.value } }))
  }
}

export async function addInaxComment(taskId: string, text: string): Promise<boolean> {
  const result = await window.api.inax.addComment(taskId, text)
  if (!result.ok) {
    toast.error(inaxErrorText(result.error))
    return false
  }
  await loadInaxComments(taskId)
  return true
}

/** Moves a task on inAX from a menu or the board, and says so as a status move by hand does. */
export function moveInaxTaskWithNotice(taskId: string, status: string, title: string): void {
  void moveInaxTask(taskId, status).then((moved) => {
    if (moved) {
      toast.success(homeMovedToLine(translate, title, inaxStatusToWords(translate, status)))
    }
  })
}
