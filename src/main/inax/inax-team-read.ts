// The team view of one organization I belong to: its 조직과제, its members with their 업무 counted by status, and
// inAX's member-status brief. Read only. The counts come from inAX's grouped answers, never from every 업무.
import type {
  InaxOrganization,
  InaxOrgTask,
  InaxTeam,
  InaxTeamMember,
  InaxTeamTask
} from '../../shared/inax/inax-types'
import { inaxSeoulMs } from './inax-home-feed-read'

export type InaxTeamCalls = { get: <T>(path: string) => Promise<T> }

const NOT_DONE = ['BACKLOG', 'PENDING', 'IN_PROGRESS', 'ON_HOLD']
/** A member's 업무 the board shows per status; past this a column is cut (157 for inAX TF's leader). */
const MEMBER_TASKS_PER_STATUS = 200
const OVERDUE_PER_MEMBER = 200

const enc = encodeURIComponent
const list = <T>(data: T[] | { content?: T[] } | null | undefined): T[] =>
  Array.isArray(data) ? data : (data?.content ?? [])

/**
 * The organizations I belong to (primary first) and, for `organizationId` or my primary one, its 조직과제,
 * members, counts and brief. A part inAX refuses stays empty; the rest still shows.
 */
export async function readInaxTeam(
  api: InaxTeamCalls,
  myMembershipId: string,
  organizationId: string | null,
  today: string
): Promise<InaxTeam> {
  const orgs = (
    (await api.get<{ organizations?: RawOrganization[] }>('/api/v1/organizations'))
      ?.organizations ?? []
  ).filter((org) => org.active !== false)
  const people =
    orgs.length === 0
      ? []
      : list(
          await api.get<RawPerson[]>(
            `/api/v1/organization-people?organizationIds=${orgs.map((org) => enc(org.id)).join(',')}`
          )
        )
  const names = new Map(orgs.map((org) => [org.id, org.name ?? '']))
  const organizations: InaxOrganization[] = people
    .filter((person) => membershipOf(person) === myMembershipId && person.organizationId)
    .map((person) => ({
      id: person.organizationId ?? '',
      name: names.get(person.organizationId ?? '') || person.organizationName || '',
      primary: person.primary === true
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary))
  const chosen =
    organizations.find((org) => org.id === organizationId)?.id ?? organizations[0]?.id ?? null
  if (!chosen) {
    return { organizations, organizationId: null, orgTasks: [], members: [], briefDate: null }
  }
  const settled = <T>(work: Promise<T>, empty: T): Promise<T> => work.catch(() => empty)
  const [orgPeople, orgTasks, brief, totals, late] = await Promise.all([
    // On its own: asked with several organizations, inAX answers one row per person and drops the rest of
    // their memberships (inAX TF's leader, whose primary organization is another).
    settled<RawPerson[]>(
      api.get<RawPerson[]>(`/api/v1/organization-people?organizationIds=${enc(chosen)}`).then(list),
      []
    ),
    settled(
      api
        .get<RawOrgTask[]>(`/api/v1/organization-tasks?organizationId=${enc(chosen)}`)
        .then((data) => list(data).map(toOrgTask)),
      []
    ),
    settled(
      api.get<{ briefDate?: string; members?: RawBrief[] }>(
        `/api/v1/organizations/${enc(chosen)}/member-status`
      ),
      null
    ),
    settled(
      api.get<{ groups?: RawGroup[] }>(
        `/api/v1/tasks/team/grouped?organizationIds=${enc(chosen)}&groupBy=assignee&perGroupSize=1`
      ),
      null
    ),
    settled(
      api.get<{ groups?: RawGroup[] }>(
        `/api/v1/tasks/team/grouped?organizationIds=${enc(chosen)}&groupBy=assignee&perGroupSize=${OVERDUE_PER_MEMBER}&${NOT_DONE.map((status) => `status=${status}`).join('&')}&dueDateTo=${today}`
      ),
      null
    )
  ])
  const headlines = new Map(
    (brief?.members ?? []).map((entry) => [
      entry.userId ?? '',
      entry.summary ? { level: entry.headlineLevel ?? 'OK', summary: entry.summary } : null
    ])
  )
  const counts = new Map(
    (totals?.groups ?? []).map((group) => [groupMember(group), group.statusCounts ?? {}])
  )
  // dueDateTo may or may not take today itself; what is due today is not late either way.
  const overdue = new Map(
    (late?.groups ?? []).map((group) => [
      groupMember(group),
      (group.content ?? []).filter((task) => task.dueDate && task.dueDate.slice(0, 10) < today)
        .length
    ])
  )
  const members: InaxTeamMember[] = orgPeople
    .filter((person) => person.organizationId === chosen)
    .map((person) => {
      const id = membershipOf(person)
      return {
        membershipId: id,
        name: person.name ?? '',
        position: person.position || null,
        leader: person.role === 'LEADER',
        headline: headlines.get(id) ?? null,
        counts: counts.get(id) ?? {},
        overdue: overdue.get(id) ?? 0
      }
    })
  return {
    organizations,
    organizationId: chosen,
    orgTasks,
    members,
    briefDate: brief?.briefDate ?? null
  }
}

/** One member's 업무 in the organization: the first page of each status, from one grouped answer. */
export async function readInaxMemberTasks(
  api: InaxTeamCalls,
  organizationId: string,
  membershipId: string
): Promise<InaxTeamTask[]> {
  const data = await api.get<{ groups?: RawGroup[] }>(
    `/api/v1/tasks/team/grouped?organizationIds=${enc(organizationId)}&memberIds=${enc(membershipId)}&groupBy=status&perGroupSize=${MEMBER_TASKS_PER_STATUS}`
  )
  return (data?.groups ?? []).flatMap((group) =>
    (group.content ?? []).map((task) => ({
      id: task.id,
      title: task.title ?? '',
      status: task.status ?? group.key ?? '',
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : null,
      // Seoul wall-clock with no zone, as inAX stamps a task's updatedAt.
      updatedAt: Number.isFinite(inaxSeoulMs(task.updatedAt))
        ? new Date(inaxSeoulMs(task.updatedAt)).toISOString()
        : null,
      owner: task.owner?.displayName ?? '',
      requester: task.requester?.displayName ?? null
    }))
  )
}

const membershipOf = (person: RawPerson): string => person.membershipId ?? person.id ?? ''

/** An assignee group's member: its 업무's owner when it holds one, else its key. */
const groupMember = (group: RawGroup): string =>
  group.content?.[0]?.ownerId ?? group.content?.[0]?.owner?.id ?? group.key ?? ''

function toOrgTask(raw: RawOrgTask): InaxOrgTask {
  const work = raw.connectedWorkStatusCounts
  return {
    id: raw.id,
    title: raw.title ?? '',
    status: raw.status ?? '',
    periodStart: raw.periodStart ?? null,
    periodEnd: raw.periodEnd ?? null,
    percent: typeof raw.progress?.percent === 'number' ? Math.round(raw.progress.percent) : null,
    work: { total: work?.total ?? 0, inProgress: work?.inProgress ?? 0, done: work?.done ?? 0 }
  }
}

type RawOrganization = { id: string; name?: string; active?: boolean }

type RawPerson = {
  id?: string
  membershipId?: string
  name?: string
  organizationId?: string
  organizationName?: string
  role?: string
  position?: string | null
  primary?: boolean
}

type RawOrgTask = {
  id: string
  title?: string
  status?: string
  periodStart?: string | null
  periodEnd?: string | null
  progress?: { percent?: number | null } | null
  connectedWorkStatusCounts?: { total?: number; inProgress?: number; done?: number } | null
}

type RawBrief = { userId?: string; headlineLevel?: string; summary?: string | null }

type RawTeamTask = {
  id: string
  title?: string
  status?: string
  dueDate?: string | null
  updatedAt?: string | null
  ownerId?: string
  owner?: { id?: string; displayName?: string } | null
  requester?: { displayName?: string } | null
}

type RawGroup = {
  key?: string
  totalCount?: number
  statusCounts?: Record<string, number>
  content?: RawTeamTask[]
}
