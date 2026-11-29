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
