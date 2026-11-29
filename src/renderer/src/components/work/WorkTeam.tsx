import React, { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { RailPageScroll } from '@/components/rail-page/RailPage'
import {
  HOME_BOARD_PAGE_CLASS,
  HOME_FOCUS_RING_CLASS,
  HOME_META_CLASS,
  HomeAvatar,
  HomeCard,
  HomeChip
} from '@/components/home/HomeCard'
import type { HomeProjectId } from '@/components/home/home-board'
import type { HomeProject } from '@/components/home/home-board-mock'
import { INAX_CLASSIC_STATUSES, inaxItemStatus, inaxStatusName } from '@/lib/inax/inax-status-map'
import { BotItemStatusIcon } from '@/components/bots/items/BotItemStatusIcon'
import { loadInaxTeam, useInaxTeam } from '@/lib/inax/inax-team-store'
import type { InaxTeam } from '../../../../shared/inax/inax-types'
import { useWorkTeamView } from './work-team-view'
import { WorkTeamMember } from './WorkTeamMember'

const ORG_TASK_ORDER: Record<string, number> = {
  IN_PROGRESS: 0,
  PENDING: 1,
  ON_HOLD: 2,
  BACKLOG: 3
}
const LEVEL_ORDER: Record<string, number> = { CONCERN: 0, WATCH: 1 }
const ORG_TASK_COLUMNS =
  'grid-cols-[minmax(0,1fr)_5rem_11.5rem_3rem_4.5rem_4.5rem] @max-[44rem]/home-card:grid-cols-[minmax(0,1fr)_5rem_11.5rem_3rem]'
const MEMBER_COLUMNS =
  'grid-cols-[10rem_minmax(0,1fr)_repeat(6,2.75rem)] @max-[44rem]/home-card:grid-cols-[10rem_minmax(0,1fr)_2.75rem_2.75rem]'
// Sticky: a long table scrolled down keeps its column names over the numbers.
const TABLE_HEAD = `sticky top-0 z-10 grid h-8 items-center gap-x-4 border-b border-border bg-card px-4 ${HOME_META_CLASS}`
const TABLE_ROW = 'grid min-h-9 items-start gap-x-4 px-4 py-2 text-[13px] leading-5'
/** Columns a narrow card leaves out: the 조직과제's 업무 counts, and a member's counts but 진행 중 and 지연. */
const WIDE_ONLY = '@max-[44rem]/home-card:hidden'

/** A local day as inAX writes it (YYYY-MM-DD). */
const isoDay = (at: Date): string =>
  `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`

/** The team scope of the Work page: the organization's 조직과제 and members, or one member's board. */
export function WorkTeamSurface({
  projects
}: {
  projects: Record<HomeProjectId, HomeProject>
}): React.JSX.Element {
  const member = useWorkTeamView((state) => state.member)
  const team = useInaxTeam((state) => state.team)
  useEffect(() => {
    // What was read before shows at once; opening reads inAX again.
    void loadInaxTeam()
  }, [])
  const person = team?.members.find((entry) => entry.membershipId === member)
  const organization = team?.organizations.find((org) => org.id === team.organizationId)
  if (team?.organizationId && person) {
    return (
      <WorkTeamMember
        organizationId={team.organizationId}
        organizationName={organization?.name ?? ''}
        member={person}
        projects={projects}
      />
    )
  }
  return <WorkTeamOverview team={team} />
}

function WorkTeamOverview({ team }: { team: InaxTeam | null }): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [allOrgTasks, setAllOrgTasks] = useState(false)
  // Read once per mount: the page shows a snapshot of the day.
  const [mountedAt] = useState(() => new Date())
  const today = isoDay(mountedAt)
  const leader = team?.members.find((member) => member.leader)
  const behind = (task: InaxTeam['orgTasks'][number]): boolean =>
    task.status !== 'DONE' && task.periodEnd !== null && task.periodEnd.slice(0, 10) < today
  const orgTasks = [...(team?.orgTasks ?? [])].sort(
    (a, b) =>
      (ORG_TASK_ORDER[a.status] ?? 4) - (ORG_TASK_ORDER[b.status] ?? 4) ||
      Number(behind(b)) - Number(behind(a)) ||
      (b.periodStart ?? '').localeCompare(a.periodStart ?? '')
  )
  const shownOrgTasks = allOrgTasks ? orgTasks : orgTasks.filter((task) => task.status !== 'DONE')
  // Who needs a look first: the leader, then inAX's brief (위험, 주의), then the most overdue.
  const members = [...(team?.members ?? [])].sort(
    (a, b) =>
      Number(b.leader) - Number(a.leader) ||
      (LEVEL_ORDER[a.headline?.level ?? ''] ?? 2) - (LEVEL_ORDER[b.headline?.level ?? ''] ?? 2) ||
      b.overdue - a.overdue ||
      a.name.localeCompare(b.name, intlLocale)
  )
  const day = (value: string | null): string => {
    if (!value) {
      return ''
    }
    const [year, month, date] = value.slice(0, 10).split('-').map(Number)
    const at = new Date(year, month - 1, date)
    return uiDateTimeFormat(
      year === mountedAt.getFullYear()
        ? { month: 'short', day: 'numeric' }
        : { year: 'numeric', month: 'short', day: 'numeric' },
      intlLocale
    ).format(at)
  }
  const countColumns = [...INAX_CLASSIC_STATUSES]

  return (
    <RailPageScroll className="scrollbar-sleek min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className={HOME_BOARD_PAGE_CLASS} data-work-team="">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <WorkTeamHeading team={team} />
          {leader ? (
            <span className="flex items-center gap-1.5 text-[13px] leading-5 text-foreground">
              <HomeAvatar name={leader.name} />
              {leader.name}
              <HomeChip>{t('work.team.leader', 'Leader')}</HomeChip>
            </span>
          ) : null}
        </div>

        <HomeCard
          title={t('work.team.orgTasks', 'Organization tasks')}
          data-work-team-card="orgTasks"
          action={
            !allOrgTasks && shownOrgTasks.length < orgTasks.length ? (
              <Button
                type="button"
                variant="ghost-muted"
                size="xs"
                data-work-team-all=""
                onClick={() => setAllOrgTasks(true)}
              >
                {t('home.activity.all', 'View all {{count}}', { count: orgTasks.length })}
              </Button>
            ) : null
          }
        >
          <div role="table" aria-label={t('work.team.orgTasks', 'Organization tasks')}>
            <div role="row" className={cn(TABLE_HEAD, ORG_TASK_COLUMNS)}>
              <span role="columnheader">{t('work.team.title', 'Title')}</span>
              <span role="columnheader">{t('taskLoop.detail.status', 'Status')}</span>
              <span role="columnheader">{t('work.team.period', 'Period')}</span>
              <span role="columnheader" className="text-right">
                {t('work.team.progress', 'Progress')}
              </span>
              <span role="columnheader" className={cn('text-right', WIDE_ONLY)}>
                {t('work.team.workInProgress', 'In progress')}
              </span>
              <span role="columnheader" className={cn('text-right', WIDE_ONLY)}>
                {t('work.team.workTotal', 'All tasks')}
              </span>
            </div>
            {shownOrgTasks.map((task) => (
              <div
                key={task.id}
                role="row"
                data-work-team-org-task={task.id}
                className={cn(TABLE_ROW, ORG_TASK_COLUMNS)}
              >
                <span role="cell" className="min-w-0 break-keep wrap-break-word text-foreground">
                  {task.title}
                </span>
                {/* The status as the item panel shows one: its icon and its word, not a chip. */}
                <span role="cell" className="flex items-center gap-1.5 text-foreground">
                  <BotItemStatusIcon
                    status={inaxItemStatus(task.status)}
                    glyph={task.status === 'BACKLOG' ? 'backlog' : undefined}
                    className="size-3.5 shrink-0"
                  />
                  {inaxStatusName(t, task.status)}
                </span>
                <span
                  role="cell"
                  data-behind={behind(task) ? '' : undefined}
                  className={cn(
                    'pt-0.5 break-keep tabular-nums',
                    behind(task) ? 'text-xs leading-4 text-destructive' : HOME_META_CLASS
                  )}
                >
                  {task.periodStart || task.periodEnd
                    ? `${day(task.periodStart)} – ${day(task.periodEnd)}`
                    : ''}
                </span>
                <span role="cell" className="text-right text-foreground tabular-nums">
                  {task.percent === null ? '' : `${task.percent}%`}
                </span>
                <span role="cell" className={cn('text-right tabular-nums', WIDE_ONLY)}>
                  {task.work.inProgress}
                </span>
                <span role="cell" className={cn('text-right tabular-nums', WIDE_ONLY)}>
                  {task.work.total}
                </span>
              </div>
            ))}
          </div>
        </HomeCard>

        <HomeCard
          title={t('work.team.members', 'Members')}
          data-work-team-card="members"
          aside={
            team?.briefDate
              ? t('work.team.briefDate', 'As of {{date}}', { date: day(team.briefDate) })
              : undefined
          }
        >
          <div role="table" aria-label={t('work.team.members', 'Members')}>
            <div role="row" className={cn(TABLE_HEAD, MEMBER_COLUMNS)}>
              <span role="columnheader">{t('work.team.member', 'Member')}</span>
              <span role="columnheader">{t('meetings.minutes.summary', 'Summary')}</span>
              {countColumns.map((status) => (
                <span
                  key={status}
                  role="columnheader"
                  className={cn('text-right', status !== 'IN_PROGRESS' && WIDE_ONLY)}
                >
                  {inaxStatusName(t, status)}
                </span>
              ))}
              <span role="columnheader" className="text-right">
                {t('home.tasks.late', 'Late')}
              </span>
            </div>
            {members.map((member) => (
              <button
                key={member.membershipId}
                type="button"
                role="row"
                data-work-team-member={member.membershipId}
                className={cn(
                  TABLE_ROW,
                  MEMBER_COLUMNS,
                  HOME_FOCUS_RING_CLASS,
                  'w-full text-left transition-colors hover:bg-accent motion-reduce:transition-none'
                )}
                onClick={() =>
                  useWorkTeamView.setState({ member: member.membershipId, taskId: null })
                }
              >
                <span role="cell" className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                  <HomeAvatar name={member.name} />
                  <span className="text-foreground">{member.name}</span>
                  {member.position ? (
                    <span className={HOME_META_CLASS}>{member.position}</span>
                  ) : null}
                </span>
                <span role="cell" className="flex min-w-0 items-start gap-2">
                  {/* Only a member at risk or to watch has a line: the same "on track" sentence on every row said nothing. */}
                  {member.headline?.level === 'CONCERN' || member.headline?.level === 'WATCH' ? (
                    <>
                      <HomeChip
                        className={
                          member.headline.level === 'CONCERN'
                            ? 'border-destructive/40 text-destructive'
                            : undefined
                        }
                      >
                        {member.headline.level === 'CONCERN'
                          ? t('work.team.concern', 'At risk')
                          : t('work.team.watch', 'Watch')}
                      </HomeChip>
                      <span className="min-w-0 break-keep wrap-break-word text-foreground">
                        {member.headline.summary}
                      </span>
                    </>
                  ) : null}
                </span>
                {countColumns.map((status) => (
                  <span
                    key={status}
                    role="cell"
                    className={cn(
                      'text-right tabular-nums',
                      member.counts[status] ? 'text-foreground' : 'text-muted-foreground',
                      status !== 'IN_PROGRESS' && WIDE_ONLY
                    )}
                  >
                    {member.counts[status] ?? 0}
                  </span>
                ))}
                <span
                  role="cell"
                  data-overdue={member.overdue > 0 ? '' : undefined}
                  className={cn(
                    'text-right tabular-nums',
                    member.overdue > 0 ? 'text-destructive' : 'text-muted-foreground'
                  )}
                >
                  {member.overdue}
                </span>
              </button>
            ))}
          </div>
        </HomeCard>
      </div>
    </RailPageScroll>
  )
}

/** The organization's name; with more than one of mine, it chooses which. */
function WorkTeamHeading({ team }: { team: InaxTeam | null }): React.JSX.Element {
  const t = useTranslate()
  const organizations = team?.organizations ?? []
  const current = organizations.find((org) => org.id === team?.organizationId)
  // Why the weight on the span: the board pages set every button's text to the regular weight.
  const name = (
    <span className="font-semibold break-keep wrap-break-word">{current?.name ?? ''}</span>
  )
  if (organizations.length < 2) {
    return <h2 className="min-h-7 text-xl leading-7 font-semibold text-foreground">{name}</h2>
  }
  return (
    <h2 className="text-xl leading-7 font-semibold text-foreground">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-work-team-organization=""
            className={cn(
              HOME_FOCUS_RING_CLASS,
              '-mx-1.5 flex items-center gap-1 rounded-md px-1.5 text-left hover:bg-accent'
            )}
          >
            {name}
            <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t('work.team.organization', 'Organization')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={team?.organizationId ?? ''}
            onValueChange={(id) => {
              useWorkTeamView.setState({ member: null, taskId: null })
              void loadInaxTeam(id)
            }}
          >
            {organizations.map((org) => (
              <DropdownMenuRadioItem key={org.id} value={org.id}>
                {org.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </h2>
  )
}
