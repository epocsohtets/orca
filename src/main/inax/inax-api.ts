import { randomUUID } from 'node:crypto'
import type {
  InaxAccount,
  InaxComment,
  InaxError,
  InaxErrorKind,
  InaxTask,
  InaxTaskCreate
} from '../../shared/inax/inax-types'
import {
  inaxSeoulMs,
  readInaxCalendar,
  readInaxHomeFeed,
  seoulWallClock
} from './inax-home-feed-read'
import { readInaxMemberTasks, readInaxTeam } from './inax-team-read'

// The same calls the inAX task MCP (@inax/task-mcp 0.3.0) makes: a personal API token as a Bearer header, and
// every answer wrapped as { success, data, errorCode, message }.
const DEFAULT_BASE_URL = 'https://api.inax.midasin.com'
const REQUEST_TIMEOUT_MS = 15_000
export function inaxBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.INAX_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '')
}

/** inAX web for the API in use: the API host without `api.` (api.inax.midasin.com → inax.midasin.com). */
export function inaxTokenPageUrl(env: NodeJS.ProcessEnv = process.env): string {
  const api = new URL(inaxBaseUrl(env))
  const web = env.INAX_WEB_BASE_URL?.trim() || `${api.protocol}//${api.host.replace(/^api\./, '')}`
  // AccessTokenSection of inAX 2.8.3.
  return `${web.replace(/\/+$/, '')}/settings?section=account`
}

/**
 * The title a task made here gets on inAX. Plain by default; a launch that must mark its tasks as tests sets
 * ORCA_INAX_TEST_TITLE_PREFIX (e.g. '[시험] '), added once.
 */
export function inaxCreatedTaskTitle(title: string, env: NodeJS.ProcessEnv = process.env): string {
  const prefix = env.ORCA_INAX_TEST_TITLE_PREFIX ?? ''
  return prefix && !title.startsWith(prefix) ? `${prefix}${title}` : title
}

export class InaxApiError extends Error {
  constructor(
    readonly kind: InaxErrorKind,
    message: string
  ) {
    super(message)
  }

  toResult(): InaxError {
    return { kind: this.kind, message: this.message }
  }
}

type Envelope = { success?: boolean; data?: unknown; errorCode?: string; message?: string }

function isEnvelope(value: unknown): value is Envelope {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function kindForStatus(status: number): InaxErrorKind {
  return status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : 'failed'
}

export type InaxClient = ReturnType<typeof createInaxClient>

export function createInaxClient(token: string, baseUrl = inaxBaseUrl()) {
  async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    let res: Response
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          // inAX records where a change came from (created_via); the MCP sends 'mcp'.
          'X-Inax-Via': 'orca'
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      })
    } catch {
      throw new InaxApiError('offline', `inAX is not reachable (${baseUrl})`)
    }
    let body: Envelope | null = null
    try {
      const parsed: unknown = await res.json()
      body = isEnvelope(parsed) ? parsed : null
    } catch {
      // A proxy error page has no JSON; the status still says what happened.
    }
    if (!res.ok || body?.success === false) {
      const detail = [body?.errorCode, body?.message].filter(Boolean).join(' ')
      throw new InaxApiError(
        kindForStatus(res.status),
        `inAX ${res.status}${detail ? `: ${detail}` : ''}`
      )
    }
    if (!body) {
      throw new InaxApiError('failed', `inAX ${res.status}: unreadable answer`)
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: each caller names the shape the inAX path answers with (@inax/task-mcp types); readers default every field.
    return body.data as T
  }

  const taskPath = (taskId: string): string => `/api/v1/tasks/${encodeURIComponent(taskId)}`

  async function me(): Promise<InaxAccount> {
    const raw = await call<{
      membershipId?: string
      user?: { name?: string; email?: string }
      tenant?: { name?: string }
    }>('/api/auth/me')
    if (!raw?.membershipId) {
      throw new InaxApiError('failed', 'inAX did not say who this token belongs to')
    }
    return {
      membershipId: raw.membershipId,
      name: raw.user?.name ?? '',
      email: raw.user?.email ?? null,
      workspace: raw.tenant?.name ?? null
    }
  }

  async function listMyTasks(): Promise<InaxTask[]> {
    // The whole list in one answer: this path has no pages.
    const raw = await call<RawTask[]>('/api/v1/tasks')
    return (raw ?? []).map(toTask)
  }

  async function setStatus(taskId: string, status: string): Promise<InaxTask> {
    return toTask(
      await call<RawTask>(`${taskPath(taskId)}/status`, { method: 'PATCH', body: { status } })
    )
  }

  async function listComments(taskId: string, myMembershipId: string): Promise<InaxComment[]> {
    const threads = await call<RawThread[]>(`${taskPath(taskId)}/comment-threads`)
    const live = (threads ?? [])
      .filter((thread) => !thread.deletedAt)
      .flatMap((thread) =>
        (thread.comments ?? [])
          .filter((comment) => !comment.deletedAt)
          .map((comment, index) => ({ thread, comment, index }))
      )
    const ids = [
      ...new Set(live.flatMap(({ comment }) => (comment.userId ? [comment.userId] : [])))
    ]
    const names = await peopleNames(ids)
    return live
      .map(({ thread, comment, index }) => ({
        id: comment.id ?? `${thread.id}:${index}`,
        authorId: comment.userId ?? null,
        author: (comment.userId && names.get(comment.userId)) || '',
        text: commentText(comment),
        createdAt: isoOrNull(comment.createdAt),
        mine: comment.userId === myMembershipId
      }))
      .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
  }

  async function peopleNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map()
    }
    try {
      const qs = ids.map((id) => `ids=${encodeURIComponent(id)}`).join('&')
      const people = await call<Record<string, { name?: string }>>(`/api/v1/people?${qs}`)
      return new Map(Object.entries(people ?? {}).map(([id, person]) => [id, person.name ?? '']))
    } catch {
      // A name is a courtesy: the comments still read without it.
      return new Map()
    }
  }

  /** An Activity comment: a new thread with one paragraph, ids made here as the inAX web client does. */
  async function addComment(taskId: string, text: string): Promise<void> {
    await call(`${taskPath(taskId)}/comment-threads`, {
      method: 'POST',
      body: {
        threadId: randomUUID(),
        documentField: 'activity',
        initialComment: {
          commentId: randomUUID(),
          body: [{ type: 'paragraph', content: [{ text, type: 'text', styles: {} }] }],
          bodyText: text
        }
      }
    })
  }

  /** A task of my own (no assignee: the token's account owns it), seen by me and those inAX shares it with. */
  async function createTask(input: InaxTaskCreate): Promise<InaxTask> {
    return toTask(
      await call<RawTask>('/api/v1/tasks', {
        method: 'POST',
        body: {
          title: input.title,
          dueDate: input.dueDate ?? undefined,
          descriptionMarkdown: input.description || undefined,
          visibility: 'RESTRICTED'
        }
      })
    )
  }

  /** Calendar, history, notifications and Pola for Home (inax-home-feed-read). */
  const homeFeed = (myMembershipId: string, tasks: readonly InaxTask[], now?: number) =>
    readInaxHomeFeed({ get: call, listComments }, myMembershipId, tasks, now)

  const calendar = (startMs: number, endMs: number) =>
    readInaxCalendar({ get: call }, startMs, endMs)

  /** An organization I belong to as its leader sees it (inax-team-read); my primary one when unset. */
  const team = (myMembershipId: string, organizationId: string | null, now = Date.now()) =>
    readInaxTeam({ get: call }, myMembershipId, organizationId, seoulWallClock(now).slice(0, 10))

  const memberTasks = (organizationId: string, membershipId: string) =>
    readInaxMemberTasks({ get: call }, organizationId, membershipId)

  return {
    me,
    listMyTasks,
    setStatus,
    listComments,
    addComment,
    createTask,
    homeFeed,
    calendar,
    team,
    memberTasks
  }
}

/** A time inAX sent, with its zone made explicit, so the renderer reads it as the same moment. */
function isoOrNull(value: string | null | undefined): string | null {
  const at = inaxSeoulMs(value)
  return Number.isFinite(at) ? new Date(at).toISOString() : (value ?? null)
}

type RawTask = {
  id: string
  title?: string
  status?: string
  dueDate?: string | null
  updatedAt?: string | null
  createdAt?: string | null
  requester?: { displayName?: string } | null
  labels?: { name?: string }[]
  descriptionMarkdown?: string | null
  organizationTaskId?: string | null
  organizationTaskTitle?: string | null
}

type RawComment = {
  id?: string
  userId?: string
  body?: unknown
  bodyText?: string
  createdAt?: string
  deletedAt?: string | null
}

type RawThread = { id: string; deletedAt?: string | null; comments?: RawComment[] }

function toTask(raw: RawTask): InaxTask {
  return {
    id: raw.id,
    title: raw.title ?? '',
    status: raw.status ?? '',
    dueDate: raw.dueDate ?? null,
    updatedAt: isoOrNull(raw.updatedAt),
    createdAt: isoOrNull(raw.createdAt),
    requester: raw.requester?.displayName ?? null,
    labels: (raw.labels ?? []).flatMap((label) => (label.name ? [label.name] : [])),
    description: raw.descriptionMarkdown || null,
    organizationTask:
      raw.organizationTaskId && raw.organizationTaskTitle
        ? { id: raw.organizationTaskId, title: raw.organizationTaskTitle }
        : null
  }
}

/** The blocks, not `bodyText`: older plain text was cut at 255 characters while the blocks kept it all. */
function commentText(comment: RawComment): string {
  const parts: string[] = []
  const collect = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(collect)
      return
    }
    if (!node || typeof node !== 'object') {
      return
    }
    if ('text' in node && typeof node.text === 'string') {
      parts.push(node.text)
    }
    collect('content' in node ? node.content : undefined)
    collect('children' in node ? node.children : undefined)
  }
  const fromBlocks = Array.isArray(comment.body)
    ? comment.body
        .map((block) => {
          parts.length = 0
          collect(block)
          return parts.join('')
        })
        .join('\n')
        .trim()
    : ''
  // Mentions are stored as @[name](id); a reader sees @name.
  return (fromBlocks || comment.bodyText || '').replace(/@\[([^\]\n]+)\]\(([^)\s]+)\)/g, '@$1')
}
