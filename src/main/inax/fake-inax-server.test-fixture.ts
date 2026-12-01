import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { FEED, ORG_TASKS, bulkTasks, linked, type Task } from './fake-inax-seed.test-fixture'
import { teamRoute } from './fake-inax-team-routes.test-fixture'
import { TEAM_THREADS } from './fake-inax-team-seed.test-fixture'
import { createFakeTask, readJson, withBodies } from './fake-inax-task-create.test-fixture'

// A local stand-in for the inAX classic API, shaped from what @inax/task-mcp 0.3.0 sends and reads: Bearer token,
// { success, data, errorCode, message } envelopes, the task list as one array, comment threads with block bodies.

export const FAKE_INAX_TOKEN = 'inax_pat_fake_good'
export const FAKE_INAX_ME = {
  membershipId: 'm-me',
  role: 'MEMBER',
  user: { name: '마코', email: 'mako@example.com' },
  tenant: { id: 'tn-1', name: '마이다스인', slug: 'midasin' }
}
/** A task the token may read but not change: its status write answers 403. */
export const FAKE_INAX_LOCKED_TASK = 't-locked'

type Thread = {
  id: string
  deletedAt: string | null
  comments: { id: string; userId: string; body: unknown; bodyText: string; createdAt: string }[]
}

/** What the fake was asked to change, in order: the check that nothing reaches inAX before I confirm. */
export type FakeInaxWrite = { kind: 'status' | 'comment' | 'create'; taskId: string; value: string }

function seed(): { tasks: Task[]; threads: Record<string, Thread[]> } & typeof FEED {
  const day = (n: number): string => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10)
  return {
    tasks: withBodies([
      {
        id: 't-1',
        title: '고객 문의 답변 템플릿 정리',
        status: 'PENDING',
        dueDate: day(0),
        updatedAt: '2026-11-28T01:00:00Z',
        ...linked(ORG_TASKS[0])
      },
      {
        id: 't-2',
        title: '12월 정산 자료 취합',
        status: 'IN_PROGRESS',
        dueDate: day(2),
        updatedAt: '2026-11-28T02:00:00Z'
      },
      {
        id: 't-3',
        title: '신규 입사자 계정 발급',
        status: 'DONE',
        dueDate: day(-3),
        updatedAt: '2026-11-27T02:00:00Z'
      },
      {
        id: 't-4',
        title: '사내 교육 일정 조율',
        status: 'ON_HOLD',
        dueDate: null,
        updatedAt: '2026-11-20T02:00:00Z'
      },
      {
        id: 't-5',
        title: '협력사 계약서 갱신 검토',
        status: 'BACKLOG',
        dueDate: null,
        updatedAt: '2026-11-19T02:00:00Z'
      },
      ...[1, 2, 3].map((n) => ({
        id: `t-old-${n}`,
        title: `지난 분기 업무 ${n}`,
        status: 'DONE',
        dueDate: null,
        updatedAt: `2026-0${n}-15T02:00:00Z`
      })),
      {
        id: FAKE_INAX_LOCKED_TASK,
        title: '팀 주간 보고 취합',
        status: 'IN_PROGRESS',
        dueDate: day(1),
        updatedAt: '2026-11-28T03:00:00Z'
      }
    ]),
    ...structuredClone(FEED),
    threads: {
      't-2': [
        {
          id: 'th-1',
          deletedAt: null,
          comments: [
            {
              id: 'c-1',
              userId: 'm-kim',
              // bodyText cut short on purpose: the blocks hold the whole comment.
              body: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: '@[마코](m-me) 11월분 영수증 먼저 부탁드려요.',
                      styles: {}
                    }
                  ]
                }
              ],
              bodyText: '@[마코](m-me) 11월분',
              createdAt: '2026-11-28T10:30:00'
            },
            {
              id: 'c-2',
              userId: 'm-me',
              body: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: '오늘 오후까지 올릴게요.', styles: {} }]
                }
              ],
              bodyText: '오늘 오후까지 올릴게요.',
              createdAt: '2026-11-28T11:10:00'
            }
          ]
        },
        { id: 'th-gone', deletedAt: '2026-11-28T00:00:00Z', comments: [] }
      ],
      ...structuredClone(TEAM_THREADS)
    }
  }
}

/** inAX stamps comments, field-changes and notifications in Seoul wall-clock with no zone; only the calendar is UTC. */
const seoulNow = (): string => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 19)

const PEOPLE: Record<string, { name: string }> = {
  'm-me': { name: '마코' },
  'm-kim': { name: '김하늘' },
  'm-kbs': { name: '김병석' }
}

function send(
  res: ServerResponse,
  status: number,
  data: unknown,
  errorCode?: string,
  message?: string
): void {
  res.writeHead(status, { 'content-type': 'application/json;charset=UTF-8' })
  res.end(
    JSON.stringify(
      status < 400 ? { success: true, data } : { success: false, errorCode, message, data: null }
    )
  )
}

export async function startFakeInaxServer(
  port = 0,
  options: { tasks?: number } = {}
): Promise<{
  baseUrl: string
  writes: FakeInaxWrite[]
  /** Every path and query asked, in order. */
  requests: string[]
  close: () => Promise<void>
}> {
  const state = seed()
  // A seed as long as a real list (275 for the owner's): what is not hand-written is generated.
  state.tasks.push(...bulkTasks(Math.max(0, (options.tasks ?? 0) - state.tasks.length)))
  const writes: FakeInaxWrite[] = []
  const requests: string[] = []
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://fake')
      requests.push(`${req.method} ${url.pathname}${url.search}`)
      if (req.headers.authorization !== `Bearer ${FAKE_INAX_TOKEN}`) {
        send(res, 401, null, 'UNAUTHORIZED', '인증이 필요합니다.')
        return
      }
      const path = url.pathname
      if (req.method === 'GET' && path === '/api/auth/me') {
        send(res, 200, FAKE_INAX_ME)
        return
      }
      if (req.method === 'GET' && path === '/api/v1/tasks') {
        send(res, 200, state.tasks)
        return
      }
      if (req.method === 'POST' && path === '/api/v1/tasks') {
        const id = `t-new-${writes.length + 1}`
        const { task, body } = await createFakeTask(req, state.tasks, id, seoulNow())
        writes.push({ kind: 'create', taskId: id, value: body })
        send(res, 200, task)
        return
      }
      if (req.method === 'GET' && path === '/api/v1/people') {
        const ids = url.searchParams.getAll('ids')
        send(
          res,
          200,
          Object.fromEntries(ids.flatMap((id) => (PEOPLE[id] ? [[id, PEOPLE[id]]] : [])))
        )
        return
      }
      if (req.method === 'GET' && path === '/api/calendar/events') {
        const start = url.searchParams.get('start') ?? ''
        const end = url.searchParams.get('end') ?? '9999'
        // The query is Seoul wall-clock; the stored times are UTC.
        const toSeoul = (utc: string): string =>
          new Date(Date.parse(`${utc}Z`) + 9 * 3_600_000).toISOString().slice(0, 19)
        send(res, 200, {
          events: state.events.filter(
            (event) => toSeoul(event.endAt) >= start && toSeoul(event.startAt) < end
          ),
          truncated: false,
          truncatedOwners: []
        })
        return
      }
      if (req.method === 'GET' && path === '/api/v1/notifications') {
        send(res, 200, {
          notifications: state.notifications,
          page: 0,
          size: 20,
          unreadCount: 1,
          hasNext: false,
          grouped: false
        })
        return
      }
      if (req.method === 'GET' && path === '/api/v1/ga/chat/threads') {
        send(res, 200, state.polaThreads)
        return
      }
      const team = req.method === 'GET' ? teamRoute(url) : null
      if (team) {
        send(res, team.status, team.data, team.errorCode, team.message)
        return
      }
      const changes = /^\/api\/v1\/tasks\/([^/]+)\/field-changes$/.exec(path)
      if (req.method === 'GET' && changes) {
        send(res, 200, state.changes[decodeURIComponent(changes[1])] ?? [])
        return
      }
      const status = /^\/api\/v1\/tasks\/([^/]+)\/status$/.exec(path)
      if (req.method === 'PATCH' && status) {
        const task = state.tasks.find((entry) => entry.id === decodeURIComponent(status[1]))
        if (!task) {
          send(res, 404, null, 'TASK_NOT_FOUND', '업무를 찾을 수 없습니다.')
          return
        }
        if (task.id === FAKE_INAX_LOCKED_TASK) {
          send(res, 403, null, 'FORBIDDEN', '이 업무를 수정할 권한이 없습니다.')
          return
        }
        const before = task.status
        task.status = String((await readJson(req)).status)
        writes.push({ kind: 'status', taskId: task.id, value: task.status })
        // inAX keeps the move in the task's history, as Home reads it back.
        ;(state.changes[task.id] ??= []).push({
          id: `fc-${writes.length}-w`,
          field: 'STATUS',
          before,
          after: task.status,
          actorUserId: FAKE_INAX_ME.membershipId,
          actorName: FAKE_INAX_ME.user.name,
          createdAt: seoulNow()
        })
        task.updatedAt = new Date().toISOString()
        send(res, 200, task)
        return
      }
      const threads = /^\/api\/v1\/tasks\/([^/]+)\/comment-threads$/.exec(path)
      if (threads) {
        const taskId = decodeURIComponent(threads[1])
        if (req.method === 'GET') {
          send(res, 200, state.threads[taskId] ?? [])
          return
        }
        if (req.method === 'POST') {
          const body = await readJson(req)
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a test double; a wrong shape fails the commentId check below.
          const initial = body.initialComment as {
            commentId: string
            body: unknown
            bodyText: string
          }
          if (body.documentField !== 'activity' || !initial?.commentId) {
            send(res, 400, null, 'INVALID_REQUEST', '잘못된 요청입니다.')
            return
          }
          writes.push({ kind: 'comment', taskId, value: initial.bodyText })
          ;(state.threads[taskId] ??= []).push({
            id: String(body.threadId),
            deletedAt: null,
            comments: [
              {
                id: initial.commentId,
                userId: FAKE_INAX_ME.membershipId,
                body: initial.body,
                bodyText: initial.bodyText,
                createdAt: seoulNow()
              }
            ]
          })
          send(res, 200, { id: body.threadId })
          return
        }
      }
      send(res, 404, null, 'NOT_FOUND', '없는 경로입니다.')
    })()
  })
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a TCP server bound above; address() is AddressInfo, never a pipe name.
  const { port: bound } = server.address() as AddressInfo
  return {
    baseUrl: `http://127.0.0.1:${bound}`,
    writes,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve()))
  }
}
