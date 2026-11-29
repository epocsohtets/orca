// Home's other sections from what inAX holds, signed in: 다가오는 일, 최근 활동, 에이전트 (Pola) and 내 하루.
// Read only; nothing here writes to inAX.
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { inaxStatusName, inaxStatusToWords } from '@/lib/inax/inax-status-map'
import type { InaxHomeFeed } from '../../../../shared/inax/inax-types'
import type { HomeAgent, HomeTask } from './home-board'
import type { HomeActivity } from './home-board-activity-mock'
import type { HomeDayBlock, HomeUpcoming, HomeUpcomingGroup } from './home-board-day-mock'
import { homeMovedToLine } from './home-task-loop-script'
import { calendarDaysBetween, formatHomeClock, inSameWeek } from './home-day'

/** As many rows as Home's other lists show: the rest is one click away. */
export const HOME_FEED_ROWS = 8
// inAX's agent, in the reader's words (폴라).
const polaName = (): string => translate('home.agents.pola', 'Pola')
const DAY_MS = 86_400_000

const dayOf = (at: number): number => new Date(at).setHours(0, 0, 0, 0)
const clockOf = (at: number): number => Math.floor((at - dayOf(at)) / 60_000)

/** The activity's `day`: minus the working days from the day `at` falls on up to `today` (addWorkdays back). */
function workdaysBack(today: number, at: number): number {
  let count = 0
  for (const day = new Date(dayOf(at)); day.getTime() < today; day.setDate(day.getDate() + 1)) {
    if (day.getDay() !== 0 && day.getDay() !== 6) {
      count += 1
    }
  }
  return -count
}

/** Home's sections from inAX for one moment: upcoming, activity, agents and the day column. */
export function inaxHomeSections(
  t: Translate,
  args: {
    feed: InaxHomeFeed | null
    tasks: readonly HomeTask[]
    today: number
    now: number
    minutes: number
    intlLocale: string
    weekday: (dayStart: number) => string
  }
): {
  upcoming: HomeUpcoming[]
  activity: HomeActivity[]
  agents: HomeAgent[]
  blocks: HomeDayBlock[]
} {
  return {
    upcoming: inaxUpcoming(t, args),
    activity: inaxActivity(t, { ...args, me: t('home.activity.me', 'I') }),
    agents: inaxAgents(args),
    blocks: inaxDayBlocks(t, args)
  }
}

/** Calendar events and my 업무 due dates, today to a week ahead, in time order. */
export function inaxUpcoming(
  t: Translate,
  args: {
    feed: InaxHomeFeed | null
    tasks: readonly HomeTask[]
    today: number
    now: number
    weekday: (dayStart: number) => string
  }
): HomeUpcoming[] {
  const { today } = args
  const groupOf = (day: number): HomeUpcomingGroup => {
    const away = calendarDaysBetween(today, day)
    return away === 0
      ? 'today'
      : away === 1
        ? 'tomorrow'
        : inSameWeek(today, day)
          ? 'week'
          : 'nextWeek'
  }
  const whenOf = (day: number, clock: string): string => {
    const group = groupOf(day)
    return group === 'today' || group === 'tomorrow' ? clock : `${args.weekday(day)} ${clock}`
  }
  const end = today + 8 * DAY_MS
  const events = (args.feed?.events ?? []).flatMap((event): HomeUpcoming[] => {
    if (event.endAt <= args.now || event.startAt >= end) {
      return []
    }
    const day = Math.max(today, dayOf(event.startAt))
    return [
      {
        id: `event-${event.id}`,
        group: groupOf(day),
        title: event.title,
        meeting: { note: '' },
        at: event.startAt,
        when: whenOf(
          day,
          event.allDay
            ? t('home.upcoming.allDay', 'All day')
            : formatHomeClock(clockOf(event.startAt))
        )
      }
    ]
  })
  const dues = args.tasks.flatMap((task): HomeUpcoming[] =>
    task.done || task.dueAt === undefined || task.dueAt < today || task.dueAt >= end
      ? []
      : [
          {
            id: `due-${task.id}`,
            group: groupOf(task.dueAt),
            title: task.title,
            taskId: task.id,
            // A deadline without a clock time sorts at the end of its day.
            at: task.dueAt + DAY_MS - 60_000,
            when: whenOf(task.dueAt, t('home.upcoming.endOfDay', 'End of day'))
          }
        ]
  )
  return [...events, ...dues].sort((a, b) => a.at - b.at).slice(0, HOME_FEED_ROWS)
}

/** Who did what to which 업무: the history and comments of my recently changed 업무, and what inAX told me. */
export function inaxActivity(
  t: Translate,
  args: { feed: InaxHomeFeed | null; tasks: readonly HomeTask[]; today: number; me: string }
): HomeActivity[] {
  const feed = args.feed
  if (!feed) {
    return []
  }
  const titleOf = (taskId: string): string =>
    args.tasks.find((task) => task.id === taskId)?.title ?? ''
  const line = (
    id: string,
    at: number,
    who: string,
    text: string,
    taskId?: string
  ): HomeActivity => ({
    id,
    day: workdaysBack(args.today, at),
    at: clockOf(at),
    who,
    text,
    byAgent: false,
    ...(taskId && titleOf(taskId) ? { taskId } : {})
  })
  const changes = feed.changes.map((change) => {
    const title = titleOf(change.taskId)
    const text =
      change.field === 'STATUS' && change.after
        ? homeMovedToLine(t, title, inaxStatusToWords(t, change.after))
        : change.field === 'DUE_DATE'
          ? t('home.inaxActivity.due', 'changed the due date of “{{title}}” to {{date}}', {
              title,
              date: change.afterLabel ?? ''
            })
          : change.field === 'ORG_LINK'
            ? t('home.inaxActivity.org', 'linked “{{title}}” to the organization task “{{org}}”', {
                title,
                org: change.afterLabel ?? ''
              })
            : t('home.inaxActivity.changed', 'changed “{{title}}”', { title })
    return line(
      `change-${change.id}`,
      change.createdAt,
      change.mine ? args.me : change.actorName || '?',
      text,
      change.taskId
    )
  })
  const comments = Object.entries(feed.comments).flatMap(([taskId, list]) =>
    list.flatMap((comment) =>
      comment.createdAt
        ? [
            line(
              `comment-${comment.id}`,
              Date.parse(comment.createdAt),
              comment.mine ? args.me : comment.author || '?',
              t('home.inaxActivity.comment', 'commented on “{{title}}”', {
                title: titleOf(taskId)
              }),
              taskId
            )
          ]
        : []
    )
  )
  const notices = feed.notifications.map((notice) =>
    line(
      `notice-${notice.id}`,
      notice.createdAt,
      'inAX',
      [notice.title, notice.content].filter(Boolean).join(' · '),
      notice.referenceType === 'TASK' && notice.referenceId ? notice.referenceId : undefined
    )
  )
  return [...changes, ...comments, ...notices]
}

/** Pola's threads as Home's agents: the ones waiting on me and running first, then the latest. */
export function inaxAgents(args: {
  feed: InaxHomeFeed | null
  tasks: readonly HomeTask[]
  now: number
  intlLocale: string
}): HomeAgent[] {
  const threads = [...(args.feed?.threads ?? [])].sort(
    (a, b) =>
      Number(b.awaiting || b.active) - Number(a.awaiting || a.active) ||
      (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0)
  )
  const pinned = threads.filter((thread) => thread.awaiting || thread.active).length
  return threads.slice(0, Math.max(HOME_FEED_ROWS, pinned)).map((thread) => {
    const task = args.tasks.find((entry) => entry.id === thread.taskId)
    return {
      id: `pola:${thread.id}`,
      name: polaName(),
      ...(task ? { taskId: task.id } : {}),
      doing: thread.title || thread.taskTitle || '',
      state: thread.awaiting ? 'waiting' : thread.active ? 'working' : 'idle',
      stage: 0,
      last:
        thread.lastActiveAt === null
          ? ''
          : formatUiRelativeTime(
              Math.min(-60_000, thread.lastActiveAt - args.now),
              args.intlLocale
            ),
      lines: thread.taskTitle ? [thread.taskTitle] : []
    }
  })
}

/**
 * What Pola waits on me for, through the one 내 확인 필요 rule: a 업무 it is linked to waits on me; one with no
 * 업무 is a row of its own, like an invitation, not a 업무.
 */
export function withPolaAsks(
  t: Translate,
  tasks: readonly HomeTask[],
  feed: InaxHomeFeed | null
): HomeTask[] {
  const waiting = (feed?.threads ?? []).filter((thread) => thread.awaiting)
  const whoLabel = t('taskLoop.who.question', 'Needs me · {{agent}}', { agent: polaName() })
  const asked = (thread: (typeof waiting)[number]): Partial<HomeTask> => ({
    who: 'waiting',
    whoLabel,
    agentId: `pola:${thread.id}`,
    askedBy: polaName(),
    polaAsk: { threadId: thread.id, title: thread.title, at: thread.lastActiveAt ?? Date.now() }
  })
  const linked = tasks.map((task) => {
    const thread = waiting.find((entry) => entry.taskId === task.id)
    // A conversation of mine with the task agent speaks for the task first.
    return thread && !task.loop && !task.done ? { ...task, ...asked(thread) } : task
  })
  const own = waiting
    .filter((thread) => !tasks.some((task) => task.id === thread.taskId))
    .map((thread): HomeTask => ({
      id: `pola-${thread.id}`,
      title: thread.title,
      due: 'today',
      dueLabel: '',
      done: false,
      who: 'waiting',
      detail: '',
      notWork: true,
      ...asked(thread)
    }))
  return [...linked, ...own]
}

/** Today's calendar events as meeting blocks and today's status changes as marks on the day column. */
export function inaxDayBlocks(
  t: Translate,
  args: { feed: InaxHomeFeed | null; tasks: readonly HomeTask[]; today: number; minutes: number }
): HomeDayBlock[] {
  const feed = args.feed
  if (!feed) {
    return []
  }
  const meetings = feed.events.flatMap((event): HomeDayBlock[] => {
    const from = clockOf(event.startAt)
    if (event.allDay || dayOf(event.startAt) !== args.today || from >= args.minutes) {
      return []
    }
    return [
      {
        id: `event-${event.id}`,
        kind: 'meeting',
        label: event.title,
        from,
        to: Math.min(
          dayOf(event.endAt) === args.today ? clockOf(event.endAt) : 24 * 60,
          args.minutes
        )
      }
    ]
  })
  const marks = feed.changes.flatMap((change): HomeDayBlock[] => {
    const title = args.tasks.find((task) => task.id === change.taskId)?.title
    if (change.field !== 'STATUS' || !title || dayOf(change.createdAt) !== args.today) {
      return []
    }
    const at = clockOf(change.createdAt)
    return [
      {
        id: `mark-${change.id}`,
        kind: 'mark',
        label: `${title} → ${change.after ? inaxStatusName(t, change.after) : (change.afterLabel ?? '')}`,
        from: at,
        to: at
      }
    ]
  })
  return [...meetings, ...marks].sort((a, b) => a.from - b.from)
}
