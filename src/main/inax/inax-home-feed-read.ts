// What Home reads from inAX besides my tasks: the calendar, my recently changed tasks' history and comments,
// my notifications and Pola's threads. Read only.
import type {
  InaxCalendarEvent,
  InaxComment,
  InaxFieldChange,
  InaxHomeFeed,
  InaxTask,
  InaxThread
} from '../../shared/inax/inax-types'

/** The two client calls the reads go through: an enveloped GET, and a task's comments with names. */
export type InaxFeedCalls = {
  get: <T>(path: string) => Promise<T>
  listComments: (taskId: string, myMembershipId: string) => Promise<InaxComment[]>
}

const SEOUL_OFFSET_MS = 9 * 3_600_000
const DAY_MS = 86_400_000
/** Home reads the history of this many of my most recently changed tasks: inAX has no feed across tasks. */
const FEED_TASKS = 10

/** inAX's calendar query is Asia/Seoul wall-clock with no zone. */
export function seoulWallClock(ms: number): string {
  return new Date(ms + SEOUL_OFFSET_MS).toISOString().slice(0, 19)
}

const HAS_ZONE = /(z|[+-]\d\d:?\d\d)$/i

/** inAX's calendar answers in UTC with no zone marker (14:00 in Seoul comes as 05:00); a date alone is a Seoul day. */
export function inaxUtcMs(value: string | null | undefined): number {
  if (!value) {
    return Number.NaN
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return Date.parse(`${value}T00:00:00+09:00`)
  }
  return Date.parse(HAS_ZONE.test(value) ? value : `${value}Z`)
}

/** Everything else inAX stamps (field-changes, comments, notifications, a task's updatedAt) is Seoul wall-clock. */
export function inaxSeoulMs(value: string | null | undefined): number {
  if (!value) {
    return Number.NaN
  }
  return Date.parse(HAS_ZONE.test(value) ? value : `${value}+09:00`)
}

async function fieldChanges(
  api: InaxFeedCalls,
  taskId: string,
  myMembershipId: string
): Promise<InaxFieldChange[]> {
  const raw = await api.get<RawFieldChange[]>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/field-changes`
  )
  return (raw ?? []).map((change, index) => ({
    id: change.id ?? `${taskId}:${index}`,
    taskId,
    field: change.field ?? '',
    after: change.after ?? null,
    beforeLabel: change.beforeLabel ?? change.before ?? null,
    afterLabel: change.afterLabel ?? change.after ?? null,
    actorName: change.actorName ?? '',
    mine: change.actorUserId === myMembershipId,
    createdAt: inaxSeoulMs(change.createdAt)
  }))
}

/** My calendar from `startMs` up to `endMs`. Read only. */
export async function readInaxCalendar(
  api: Pick<InaxFeedCalls, 'get'>,
  startMs: number,
  endMs: number
): Promise<InaxCalendarEvent[]> {
  const data = await api.get<{ events?: RawEvent[] }>(
    `/api/calendar/events?start=${seoulWallClock(startMs)}&end=${seoulWallClock(endMs)}`
  )
  return (data?.events ?? []).map(toEvent).filter((event) => Number.isFinite(event.startAt))
}

/**
 * Calendar from today to a week ahead, the history and comments of my recently changed tasks, my
 * notifications and Pola's threads. Read only; a part inAX refuses stays empty and the rest still shows.
 */
export async function readInaxHomeFeed(
  api: InaxFeedCalls,
  myMembershipId: string,
  tasks: readonly InaxTask[],
  now = Date.now()
): Promise<InaxHomeFeed> {
  const dayStart = Math.floor((now + SEOUL_OFFSET_MS) / DAY_MS) * DAY_MS - SEOUL_OFFSET_MS
  const recent = tasks
    .filter((task) => task.updatedAt && Date.parse(task.updatedAt) >= now - 7 * DAY_MS)
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    .slice(0, FEED_TASKS)
  const settled = <T>(work: Promise<T>, empty: T): Promise<T> => work.catch(() => empty)
  const [events, changes, comments, notifications, threads] = await Promise.all([
    settled(readInaxCalendar(api, dayStart, dayStart + 8 * DAY_MS), []),
    Promise.all(recent.map((task) => settled(fieldChanges(api, task.id, myMembershipId), []))),
    Promise.all(
      recent.map(
        async (task) =>
          [task.id, await settled(api.listComments(task.id, myMembershipId), [])] as const
      )
    ),
    settled(
      api
        .get<{ notifications?: RawNotification[] }>('/api/v1/notifications?page=0&size=20')
        .then((data) => (data?.notifications ?? []).map(toNotification)),
      []
    ),
    settled(
      api
        .get<RawPolaThread[] | { items?: RawPolaThread[]; threads?: RawPolaThread[] }>(
          '/api/v1/ga/chat/threads?limit=20'
        )
        .then((data) =>
          (Array.isArray(data) ? data : (data?.items ?? data?.threads ?? []))
            .filter((thread) => !thread.archivedAt)
            .map(toPolaThread)
        ),
      []
    )
  ])
  return {
    events,
    changes: changes.flat().filter((change) => Number.isFinite(change.createdAt)),
    comments: Object.fromEntries(comments),
    notifications: notifications.filter((entry) => Number.isFinite(entry.createdAt)),
    threads
  }
}

type RawEvent = {
  id?: string | number
  title?: string
  startAt?: string
  endAt?: string
  allDay?: boolean
  location?: string | null
}

function toEvent(raw: RawEvent, index: number) {
  // An all-day event is its Seoul day, whatever hour inAX stamps on it.
  const at = (value: string | undefined): number =>
    raw.allDay && value ? inaxUtcMs(value.slice(0, 10)) : inaxUtcMs(value)
  const startAt = at(raw.startAt)
  return {
    id: String(raw.id ?? `event-${index}`),
    title: raw.title ?? '',
    startAt,
    endAt: raw.endAt ? at(raw.endAt) : startAt,
    allDay: raw.allDay === true,
    location: raw.location ?? null
  }
}

type RawFieldChange = {
  id?: string
  field?: string
  before?: string | null
  after?: string | null
  beforeLabel?: string | null
  afterLabel?: string | null
  actorUserId?: string
  actorName?: string
  createdAt?: string
}

type RawNotification = {
  id?: string | number
  title?: string
  content?: string
  createdAt?: string
  referenceType?: string | null
  referenceId?: string | number | null
}

function toNotification(raw: RawNotification, index: number) {
  return {
    id: String(raw.id ?? `notification-${index}`),
    title: raw.title ?? '',
    content: raw.content ?? '',
    createdAt: inaxSeoulMs(raw.createdAt),
    referenceType: raw.referenceType ?? null,
    referenceId:
      raw.referenceId === null || raw.referenceId === undefined ? null : String(raw.referenceId)
  }
}

type RawPolaThread = {
  id: string
  title?: string | null
  taskId?: string | null
  taskTitle?: string | null
  activeStatus?: string | null
  awaitingUserQuestion?: boolean
  awaitingToolRequest?: boolean
  hasActiveDelegation?: boolean
  lastActiveAt?: string | null
  archivedAt?: string | null
}

function toPolaThread(raw: RawPolaThread): InaxThread {
  const lastActiveAt = inaxUtcMs(raw.lastActiveAt)
  return {
    id: raw.id,
    title: raw.title ?? '',
    taskId: raw.taskId ?? null,
    taskTitle: raw.taskTitle ?? null,
    // shortcut: any activeStatus but IDLE reads as working; check the values inAX sends once a thread runs.
    active:
      Boolean(raw.hasActiveDelegation) || Boolean(raw.activeStatus && raw.activeStatus !== 'IDLE'),
    awaiting: Boolean(raw.awaitingUserQuestion || raw.awaitingToolRequest),
    lastActiveAt: Number.isFinite(lastActiveAt) ? lastActiveAt : null
  }
}
