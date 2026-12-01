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
  /** When it was made on inAX; the same on every device and after a restart. */
  createdAt?: string | null
  requester: string | null
  labels: string[]
  /** The body as inAX renders it to markdown (`descriptionMarkdown`), when it has one. */
  description?: string | null
  /** The organization task (조직과제) this task is linked to, when it is. */
  organizationTask: { id: string; title: string } | null
}

/** inAX's own status values in the product's five words (백로그 · 할 일 · 진행 중 · 완료 · 보류); a value not listed is shown as it is. */
export const INAX_STATUS_WORDS: Record<string, string> = {
  BACKLOG: '백로그',
  PENDING: '할 일',
  IN_PROGRESS: '진행 중',
  ON_HOLD: '보류',
  DONE: '완료'
}

/** What Orca puts on a task it creates on inAX. */
export type InaxTaskCreate = {
  title: string
  dueDate: string | null
  description: string
  /** What the task is for (a meeting's follow-up). With it the task is made once, whatever is asked again. */
  onceFor?: string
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

/** An organization I belong to, as the team view offers it. */
export type InaxOrganization = { id: string; name: string; primary: boolean }

/** One 조직과제 of an organization; `percent` is inAX's progress, the work counts its connected 업무. */
export type InaxOrgTask = {
  id: string
  title: string
  status: string
  periodStart: string | null
  periodEnd: string | null
  percent: number | null
  work: { total: number; inProgress: number; done: number }
}

/** One member of the organization, with their 업무 counted by inAX status. */
export type InaxTeamMember = {
  membershipId: string
  name: string
  position: string | null
  leader: boolean
  /** inAX's member-status brief: OK, WATCH or CONCERN, and its sentence. */
  headline: { level: string; summary: string } | null
  /** By inAX status; empty when inAX did not answer. */
  counts: Record<string, number>
  /** Not done and due before today. */
  overdue: number
}

/** The team view of one organization. */
export type InaxTeam = {
  organizations: InaxOrganization[]
  organizationId: string | null
  orgTasks: InaxOrgTask[]
  members: InaxTeamMember[]
  /** The day inAX wrote the member-status brief (YYYY-MM-DD). */
  briefDate: string | null
}

/** A member's 업무 as the team view reads it (`GET /api/v1/tasks/team`). */
export type InaxTeamTask = {
  id: string
  title: string
  status: string
  dueDate: string | null
  updatedAt: string | null
  owner: string
  requester: string | null
}
