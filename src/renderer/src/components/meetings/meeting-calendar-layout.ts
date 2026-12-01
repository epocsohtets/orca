import type { InaxCalendarEvent } from '../../../../shared/inax/inax-types'
import { addDays } from './meeting-schedule'
import type { Meeting } from './meeting-types'

export type CalendarView = 'day' | 'week' | 'month'

/** One thing on the calendar: a meeting made here, or an inAX calendar event (read only, `meeting` null). */
export type CalendarEntry = {
  id: string
  title: string
  startsAt: number
  endsAt: number
  allDay: boolean
  place: string
  meeting: Meeting | null
}

export function calendarEntries(
  meetings: readonly Meeting[],
  events: readonly InaxCalendarEvent[]
): CalendarEntry[] {
  return [
    ...meetings.map((meeting) => ({
      id: meeting.id,
      title: meeting.title,
      startsAt: meeting.startsAt,
      endsAt: meeting.endsAt,
      allDay: false,
      place: meeting.place,
      meeting
    })),
    ...events.map((event) => ({
      id: `event-${event.id}`,
      title: event.title,
      startsAt: event.startAt,
      endsAt: event.endAt,
      allDay: event.allDay,
      place: event.location ?? '',
      meeting: null
    }))
  ].sort((a, b) => a.startsAt - b.startsAt)
}

/** The local midnights a view shows: the day, its Monday-to-Sunday week, or the whole weeks of its month. */
export function calendarDays(view: CalendarView, anchor: number): number[] {
  const day = addDays(anchor, 0)
  if (view === 'day') {
    return [day]
  }
  const monday = (from: number): number => addDays(from, -((new Date(from).getDay() + 6) % 7))
  if (view === 'week') {
    const start = monday(day)
    return [0, 1, 2, 3, 4, 5, 6].map((index) => addDays(start, index))
  }
  const date = new Date(day)
  const start = monday(new Date(date.getFullYear(), date.getMonth(), 1).getTime())
  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
  const days: number[] = []
  for (let at = start; at < nextMonth || days.length % 7 !== 0; at = addDays(at, 1)) {
    days.push(at)
  }
  return days
}

/** The anchor one day, week or month away. */
export function shiftCalendar(view: CalendarView, anchor: number, step: number): number {
  if (view === 'month') {
    const date = new Date(anchor)
    return new Date(date.getFullYear(), date.getMonth() + step, 1).getTime()
  }
  return addDays(anchor, step * (view === 'week' ? 7 : 1))
}

export const startsOnDay = (entry: CalendarEntry, day: number): boolean =>
  entry.startsAt < addDays(day, 1) && Math.max(entry.endsAt, entry.startsAt + 1) > day

/** One row of the hour grid. A block covers whole rows, so two blocks that share a row would cover each other. */
export const ROW_MINUTES = 5
/** The shortest a block is drawn: at the grid's scale, one title line that can be read and picked. */
export const MIN_BLOCK_MINUTES = 15

/** How far below its own time a short block may be drawn to stand under another short block of that time. */
const STACK_SLIP_MINUTES = 60

export type DaySegment = {
  entry: CalendarEntry
  /**
   * Minutes from this day's midnight, cut to the day: a meeting across midnight is one segment on each day.
   * This is where the block is drawn: on whole rows, never shorter than MIN_BLOCK_MINUTES. The meeting's own
   * times say when it was.
   */
  from: number
  to: number
  /** One of a stack of short blocks of one time: every block of the stack says when it starts, moved or not. */
  stacked?: true
  /** Which of the `lanes` side-by-side places it takes among the meetings it overlaps. */
  lane: number
  lanes: number
}

/** The timed entries of one day, each beside the ones whose blocks it would cover. */
export function daySegments(entries: readonly CalendarEntry[], day: number): DaySegment[] {
  const next = addDays(day, 1)
  const segments: DaySegment[] = entries
    .filter((entry) => !entry.allDay && startsOnDay(entry, day))
    .map((entry) => {
      const start = Math.max(0, Math.round((entry.startsAt - day) / 60_000))
      const end = entry.endsAt >= next ? 1440 : Math.round((entry.endsAt - day) / 60_000)
      // A short meeting at the day's end keeps its whole block inside the day.
      const from = Math.min(start - (start % ROW_MINUTES), 1440 - MIN_BLOCK_MINUTES)
      const to = Math.ceil(end / ROW_MINUTES) * ROW_MINUTES
      return { entry, from, to: Math.max(to, from + MIN_BLOCK_MINUTES), lane: 0, lanes: 1 }
    })
    .sort((a, b) => a.from - b.from || b.to - a.to)
  // Short meetings at one time are stacked, each at its full width under the one before it: side by side, half a
  // week's column has no room for either title. A block is drawn no later than STACK_SLIP_MINUTES after its time.
  let stackedTo = -1
  let above: DaySegment | null = null
  for (const segment of segments) {
    if (segment.to - segment.from !== MIN_BLOCK_MINUTES) {
      continue
    }
    const slip = stackedTo - segment.from
    if (slip > 0 && slip <= STACK_SLIP_MINUTES && stackedTo + MIN_BLOCK_MINUTES <= 1440) {
      segment.from = stackedTo
      segment.to = stackedTo + MIN_BLOCK_MINUTES
      segment.stacked = true
      if (above) {
        above.stacked = true
      }
    }
    stackedTo = segment.to
    above = segment
  }
  segments.sort((a, b) => a.from - b.from || b.to - a.to)
  let cluster: DaySegment[] = []
  let clusterEnd = -1
  const close = (): void => {
    const lanes = Math.max(0, ...cluster.map((segment) => segment.lane)) + 1
    cluster.forEach((segment) => (segment.lanes = lanes))
    cluster = []
  }
  for (const segment of segments) {
    if (segment.from >= clusterEnd) {
      close()
    }
    const taken = cluster.filter((other) => other.to > segment.from).map((other) => other.lane)
    while (taken.includes(segment.lane)) {
      segment.lane += 1
    }
    cluster.push(segment)
    clusterEnd = Math.max(clusterEnd, segment.to)
  }
  close()
  return segments
}

/** The next meeting or event that has not ended and has no minutes yet. */
export function nextUpcoming(entries: readonly CalendarEntry[], now: number): CalendarEntry | null {
  return (
    entries.find((entry) => !entry.allDay && entry.endsAt > now && !entry.meeting?.minutes) ?? null
  )
}
