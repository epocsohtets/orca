// The fake inAX's team reads: organizations, their people, 조직과제, the member-status brief and team 업무, with
// the filters and grouping inAX classic 2.8.3 takes (mako, 2026-11-29).
import {
  MEMBER_STATUS,
  ORGANIZATIONS,
  STATUS_LABELS,
  TEAM_ORG_TASKS,
  TEAM_PEOPLE,
  TEAM_TASKS,
  type FakeTeamTask
} from './fake-inax-team-seed.test-fixture'

export type FakeAnswer = { status: number; data: unknown; errorCode?: string; message?: string }

/** A list parameter as inAX takes it: repeated, or comma-separated. */
function many(url: URL, name: string): string[] {
  return url.searchParams.getAll(name).flatMap((value) => value.split(',').filter(Boolean))
}

function teamTasks(url: URL): FakeTeamTask[] {
  const orgs = many(url, 'organizationIds')
  const members = many(url, 'memberIds')
  const statuses = many(url, 'status')
  const dueTo = url.searchParams.get('dueDateTo')
  return TEAM_TASKS.filter(
    (task) =>
      (orgs.length === 0 || orgs.includes(task.organizationId)) &&
      (members.length === 0 || members.includes(task.ownerId)) &&
      (statuses.length === 0 || statuses.includes(task.status)) &&
      (!dueTo || (task.dueDate !== null && task.dueDate <= dueTo))
  )
}

function groupsOf(
  tasks: readonly FakeTeamTask[],
  by: string
): { key: string; label: string; tasks: FakeTeamTask[] }[] {
  const groups = new Map<string, { key: string; label: string; tasks: FakeTeamTask[] }>()
  for (const task of tasks) {
    const key = by === 'status' ? task.status : task.ownerId
    const label = by === 'status' ? (STATUS_LABELS[key] ?? key) : task.owner.displayName
    const group = groups.get(key) ?? { key, label, tasks: [] }
    group.tasks.push(task)
    groups.set(key, group)
  }
  return [...groups.values()]
}

const statusCounts = (tasks: readonly FakeTeamTask[]): Record<string, number> =>
  tasks.reduce<Record<string, number>>((counts, task) => {
    counts[task.status] = (counts[task.status] ?? 0) + 1
    return counts
  }, {})

/** The team view's reads; null for any other path. */
export function teamRoute(url: URL): FakeAnswer | null {
  const path = url.pathname
  const ok = (data: unknown): FakeAnswer => ({ status: 200, data })
  if (path === '/api/v1/organizations') {
    return ok({ organizations: ORGANIZATIONS, count: ORGANIZATIONS.length })
  }
  if (path === '/api/v1/organization-people') {
    const orgs = many(url, 'organizationIds')
    const rows = TEAM_PEOPLE.filter((person) => orgs.includes(person.organizationId))
    if (orgs.length < 2) {
      return ok(rows)
    }
    // As the real inAX does (mako, 2026-11-30): asked with several organizations, one row per person, their
    // primary membership when asked, so inAX TF's leader (primary elsewhere) is not in the TF's rows.
    const kept = new Map<string, (typeof rows)[number]>()
    for (const person of rows) {
      if (!kept.has(person.userId) || person.primary) {
        kept.set(person.userId, person)
      }
    }
    return ok([...kept.values()])
  }
  if (path === '/api/v1/organization-tasks') {
    const org = url.searchParams.get('organizationId')
    return ok(TEAM_ORG_TASKS.filter((task) => task.organizationId === org))
  }
  if (/^\/api\/v1\/organizations\/[^/]+\/member-status$/.test(path)) {
    return ok(MEMBER_STATUS)
  }
  if (path === '/api/v1/tasks/team/grouped') {
    const by = url.searchParams.get('groupBy')
    if (!by) {
      return {
        status: 400,
        data: null,
        errorCode: 'INVALID_REQUEST',
        message: 'groupBy가 필요합니다.'
      }
    }
    const size = Number(url.searchParams.get('perGroupSize') ?? 20)
    return ok({
      groups: groupsOf(teamTasks(url), by).map((group) => ({
        key: group.key,
        label: group.label,
        totalCount: group.tasks.length,
        statusCounts: statusCounts(group.tasks),
        content: group.tasks.slice(0, size),
        hasMore: group.tasks.length > size
      }))
    })
  }
  if (path === '/api/v1/tasks/team') {
    const tasks = teamTasks(url)
    const page = Number(url.searchParams.get('page') ?? 0)
    const size = Number(url.searchParams.get('size') ?? 20)
    const by = url.searchParams.get('groupBy')
    return ok({
      content: tasks.slice(page * size, (page + 1) * size),
      totalElements: tasks.length,
      totalPages: Math.ceil(tasks.length / size),
      number: page,
      size,
      groupCounts: by
        ? groupsOf(tasks, by).map((group) => ({
            key: group.key,
            label: group.label,
            count: group.tasks.length,
            statusCounts: statusCounts(group.tasks)
          }))
        : null
    })
  }
  return null
}
