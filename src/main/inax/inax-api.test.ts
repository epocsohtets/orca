import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createInaxClient, inaxCreatedTaskTitle, inaxTokenPageUrl } from './inax-api'
import {
  FAKE_INAX_LOCKED_TASK,
  FAKE_INAX_TOKEN,
  startFakeInaxServer
} from './fake-inax-server.test-fixture'
import { TEAM_TASKS } from './fake-inax-team-seed.test-fixture'

describe('inAX classic client against a server that answers like inAX', () => {
  let server: Awaited<ReturnType<typeof startFakeInaxServer>>
  beforeAll(async () => {
    server = await startFakeInaxServer()
  })
  afterAll(() => server.close())

  it('reads my tasks, writes a status, and reads back the comment it adds', async () => {
    const api = createInaxClient(FAKE_INAX_TOKEN, server.baseUrl)
    const me = await api.me()
    expect(me).toEqual({
      membershipId: 'm-me',
      name: '마코',
      email: 'mako@example.com',
      workspace: '마이다스인'
    })

    const tasks = await api.listMyTasks()
    expect(tasks.map((task) => [task.id, task.status])).toContainEqual(['t-1', 'PENDING'])

    expect((await api.setStatus('t-1', 'IN_PROGRESS')).status).toBe('IN_PROGRESS')
    expect((await api.listMyTasks()).find((task) => task.id === 't-1')?.status).toBe('IN_PROGRESS')

    const before = await api.listComments('t-2', me.membershipId)
    // Deleted threads drop out, the block text wins over a cut bodyText, and mention markers read as @name.
    expect(before.map((c) => [c.author, c.text, c.mine])).toEqual([
      ['김하늘', '@마코 11월분 영수증 먼저 부탁드려요.', false],
      ['마코', '오늘 오후까지 올릴게요.', true]
    ])
    await api.addComment('t-2', '올렸습니다.\n확인 부탁드려요.')
    const after = await api.listComments('t-2', me.membershipId)
    expect(after.at(-1)).toMatchObject({ text: '올렸습니다.\n확인 부탁드려요.', mine: true })
  })

  it('reads Home from inAX: calendar times moved from UTC, recent history, notifications and Pola', async () => {
    const api = createInaxClient(FAKE_INAX_TOKEN, server.baseUrl)
    const tasks = await api.listMyTasks()
    expect(tasks.find((task) => task.id === 't-1')?.organizationTask).toEqual({
      id: 'org-1',
      title: '[기반 개발 협업] 폴라 개선 및 업무 에이전트 연동 준비'
    })
    // 14:00 in Seoul on 11-29: inAX sends 2026-11-29T05:00:00 with no zone.
    const feed = await api.homeFeed('m-me', tasks, Date.parse('2026-11-29T10:00:00+09:00'))
    expect(
      feed.events.map((event) => [event.title, new Date(event.startAt).toISOString()])
    ).toEqual([
      ['[시험] 주간 회의', '2026-11-29T05:00:00.000Z'],
      ['[시험] 고객사 통화', '2026-11-29T07:00:00.000Z'],
      ['[시험] 예산 검토', '2026-11-30T01:00:00.000Z'],
      ['[시험] 출시 점검', '2026-12-02T06:00:00.000Z']
    ])
    expect(feed.changes.map((change) => [change.id, change.afterLabel, change.mine])).toEqual(
      expect.arrayContaining([
        ['fc-1', '대기', false],
        ['fc-2', '진행 중', true]
      ])
    )
    // Field-changes, comments and notifications are Seoul wall-clock: 09:30 in Seoul is 00:30 UTC, not 18:30.
    const seoul = (wall: string): string => new Date(`${wall}+09:00`).toISOString()
    expect(
      new Date(feed.changes.find((change) => change.id === 'fc-1')?.createdAt ?? 0).toISOString()
    ).toBe(seoul('2026-11-29T09:30:00'))
    expect(feed.comments['t-2']?.[0]).toMatchObject({
      author: '김하늘',
      createdAt: seoul('2026-11-28T10:30:00')
    })
    expect(feed.notifications.map((entry) => [entry.referenceId, entry.createdAt])).toEqual([
      ['t-1', Date.parse('2026-11-29T09:31:00+09:00')]
    ])
    // The archived thread is gone; waiting on me and running read apart.
    expect(feed.threads.map((thread) => [thread.id, thread.awaiting, thread.active])).toEqual([
      ['pt-1', true, false],
      ['pt-2', false, true],
      ['pt-3', false, false]
    ])
  })

  it('reads the team of my primary organization from grouped counts, never every 업무', async () => {
    const api = createInaxClient(FAKE_INAX_TOKEN, server.baseUrl)
    const asked = server.requests.length
    const team = await api.team('m-me', null, Date.parse('2026-11-29T10:00:00+09:00'))
    // Asked with every organization, inAX keeps one row per person: my 재무팀 membership is not in it.
    expect(team.organizations).toEqual([
      { id: 'org-tf', name: 'SK상품전략실 inAX TF', primary: true }
    ])
    expect(team.organizationId).toBe('org-tf')
    expect(team.orgTasks).toHaveLength(185)
    expect(team.orgTasks.filter((task) => task.status === 'DONE')).toHaveLength(142)
    // The leader's primary organization is another: only the TF's own answer holds him.
    expect(team.members).toHaveLength(23)
    const leader = team.members.find((member) => member.leader)
    expect(leader).toMatchObject({ membershipId: 'm-kbs', name: '김병석', position: 'CP' })
    const total = (member: (typeof team.members)[number]): number =>
      Object.values(member.counts).reduce((sum, count) => sum + count, 0)
    expect(total(leader!)).toBe(157)
    expect(team.members.reduce((sum, member) => sum + total(member), 0)).toBe(2394)
    // Late is not done and due before today; due today is not late.
    const late = TEAM_TASKS.filter(
      (task) => task.status !== 'DONE' && task.dueDate !== null && task.dueDate < '2026-11-29'
    )
    expect(team.members.reduce((sum, member) => sum + member.overdue, 0)).toBe(late.length)
    expect(late.length).toBeGreaterThan(0)
    // The brief is joined by membershipId.
    expect(team.members.find((member) => member.name === '최유진')?.headline?.level).toBe('CONCERN')
    expect(team.briefDate).toBe('2026-11-26')
    // Counts come from grouped answers: no read pages through the team's 2394 업무.
    const reads = server.requests.slice(asked)
    expect(reads.filter((path) => path.includes('/tasks/team')).length).toBeLessThanOrEqual(2)
    expect(reads.every((path) => !path.startsWith('GET /api/v1/tasks/team?'))).toBe(true)

    const tasks = await api.memberTasks('org-tf', 'm-kbs')
    expect(tasks).toHaveLength(157)
    expect(new Set(tasks.map((task) => task.owner))).toEqual(new Set(['김병석']))
  })

  it('points at inAX web for the API in use', () => {
    expect(inaxTokenPageUrl({})).toBe('https://inax.midasin.com/settings?section=account')
    expect(inaxTokenPageUrl({ INAX_API_BASE_URL: 'https://api.inax.kr-dv-jainwon.com/' })).toBe(
      'https://inax.kr-dv-jainwon.com/settings?section=account'
    )
  })

  it('tells a refused token, a refused write, and an unreachable host apart', async () => {
    await expect(createInaxClient('inax_pat_wrong', server.baseUrl).me()).rejects.toMatchObject({
      kind: 'unauthorized'
    })
    await expect(
      createInaxClient(FAKE_INAX_TOKEN, server.baseUrl).setStatus(FAKE_INAX_LOCKED_TASK, 'DONE')
    ).rejects.toMatchObject({ kind: 'forbidden' })
    await expect(
      createInaxClient(FAKE_INAX_TOKEN, 'http://127.0.0.1:1').me()
    ).rejects.toMatchObject({
      kind: 'offline'
    })
  })
})

describe('the title of a task made on inAX', () => {
  it('is what was asked by default, and takes the test prefix once only when the launch sets it', () => {
    expect(inaxCreatedTaskTitle('사내 위키 목차 개편', {})).toBe('사내 위키 목차 개편')
    const demo = { ORCA_INAX_TEST_TITLE_PREFIX: '[시험] ' }
    expect(inaxCreatedTaskTitle('사내 위키 목차 개편', demo)).toBe('[시험] 사내 위키 목차 개편')
    expect(inaxCreatedTaskTitle('[시험] 사내 위키 목차 개편', demo)).toBe(
      '[시험] 사내 위키 목차 개편'
    )
  })
})
