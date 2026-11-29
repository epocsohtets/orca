/** inAX classic as Orca reads it: what the main process returns over IPC. */

/** Why a call failed, as the card and the board tell it. */
export type InaxErrorKind = 'unauthorized' | 'forbidden' | 'offline' | 'failed'
export type InaxError = { kind: InaxErrorKind; message: string }
export type InaxResult<T> = { ok: true; value: T } | { ok: false; error: InaxError }

export type InaxAccount = {
  /** The name this workspace shows for me (`user.name` of `/api/auth/me`). */
  name: string
  email: string | null
  membershipId: string
  /** The workspace (tenant) name. */
  workspace: string | null
}

/** One task from `GET /api/v1/tasks` (scope mine). `status` is inAX's own value, unmapped. */
export type InaxTask = {
  id: string
  title: string
  status: string
  dueDate: string | null
  updatedAt: string | null
  requester: string | null
  labels: string[]
  /** The organization task (조직과제) this task is linked to, when it is. */
  organizationTask: { id: string; title: string } | null
}

/** One calendar event; `startAt` and `endAt` are epoch ms (inAX sends UTC without a zone marker). */
export type InaxCalendarEvent = {
  id: string
  title: string
  startAt: number
  endAt: number
  allDay: boolean
  location: string | null
}

/** One change to a task's field (STATUS, DUE_DATE, ORG_LINK, …), as inAX words it. */
export type InaxFieldChange = {
  id: string
  taskId: string
  field: string
  /** inAX's own value (a status is PENDING, IN_PROGRESS, …); the labels are its words for people. */
  after: string | null
  beforeLabel: string | null
  afterLabel: string | null
  actorName: string
  mine: boolean
  createdAt: number
}

/** One notification I received. */
export type InaxNotification = {
  id: string
  title: string
  content: string
  createdAt: number
  referenceType: string | null
  referenceId: string | null
}

/** One Pola (inAX's agent) chat thread. */
export type InaxThread = {
  id: string
  title: string
  taskId: string | null
  taskTitle: string | null
  /** Pola is working on it now. */
  active: boolean
  /** Pola waits on my answer or my approval. */
  awaiting: boolean
  lastActiveAt: number | null
}

/** What Home reads from inAX besides my tasks; a part inAX did not answer is empty. */
export type InaxHomeFeed = {
  events: InaxCalendarEvent[]
  changes: InaxFieldChange[]
  comments: Record<string, InaxComment[]>
  notifications: InaxNotification[]
  threads: InaxThread[]
}

export type InaxComment = {
  id: string
  authorId: string | null
  author: string
  text: string
  createdAt: string | null
  mine: boolean
}

export type InaxConnection = (
  | { connected: false }
  | { connected: true; account: InaxAccount | null; error?: InaxError }
) & {
  /** inAX web's settings page where a personal API token is made, for the inAX in use. */
  tokenPageUrl: string
}
