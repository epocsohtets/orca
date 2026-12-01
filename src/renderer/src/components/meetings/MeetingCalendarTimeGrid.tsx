import React, { useLayoutEffect, useRef } from 'react'
import { useIntlLocale } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { cn } from '@/lib/class-names'
import { daySegments, startsOnDay, type CalendarEntry } from './meeting-calendar-layout'
import { BLOCK_CLASS, EntryMark } from './MeetingCalendarBlock'
import { useMeetingText } from './MeetingParts'
import { sameDay } from './meeting-schedule'

/** One grid row is five minutes; a row grows when a block's words need more room, and the hour lines follow. */
const ROW_MINUTES = 5
const ROWS = 1440 / ROW_MINUTES
const row = (minutes: number): number => Math.floor(minutes / ROW_MINUTES) + 1
/** Each day splits into this many tracks, shared out among meetings that overlap. */
const LANE_TRACKS = 12
const FIRST_HOUR_SHOWN = 8
const AXIS_COLUMN = '3.5rem'

function DayHeading({
  day,
  today,
  entries,
  pickedId,
  onPick
}: {
  day: number
  today: number
  entries: readonly CalendarEntry[]
  pickedId: string | null
  onPick: (id: string) => void
}): React.JSX.Element {
  const intlLocale = useIntlLocale()
  const isToday = sameDay(day, today)
  const allDay = entries.filter((entry) => entry.allDay && startsOnDay(entry, day))
  return (
    <div
      className="flex min-w-0 flex-col gap-1 border-l border-border px-1.5 py-2"
      data-meeting-calendar-day={isToday ? 'today' : ''}
      aria-current={isToday ? 'date' : undefined}
    >
      <div className="flex items-center gap-1.5 text-xs leading-5 text-muted-foreground">
        <span>{uiDateTimeFormat({ weekday: 'short' }, intlLocale).format(day)}</span>
        <span
          className={cn(
            'flex h-5 min-w-5 items-center justify-center rounded-full px-1 tabular-nums',
            isToday ? 'bg-foreground font-medium text-background' : 'text-foreground'
          )}
        >
          {new Date(day).getDate()}
        </span>
      </div>
      {allDay.map((entry) => (
        <button
          key={entry.id}
          type="button"
          className={BLOCK_CLASS}
          data-meeting-calendar-entry={entry.id}
          data-current={entry.id === pickedId}
          onClick={() => onPick(entry.id)}
        >
          <span className="break-keep wrap-anywhere">{entry.title}</span>
        </button>
      ))}
    </div>
  )
}

/** Days side by side on an hour axis: each meeting is a block at its time. */
export function TimeGrid({
  days,
  entries,
  today,
  now,
  pickedId,
  onPick
}: {
  days: readonly number[]
  entries: readonly CalendarEntry[]
  today: number
  now: number
  pickedId: string | null
  onPick: (id: string) => void
}): React.JSX.Element {
  const text = useMeetingText()
  const scroller = useRef<HTMLDivElement>(null)
  const firstHour = useRef<HTMLDivElement>(null)
  const firstDay = days[0]
  useLayoutEffect(() => {
    // The working day first: the night is above it, one scroll away.
    if (scroller.current && firstHour.current) {
      scroller.current.scrollTop = firstHour.current.offsetTop
    }
  }, [firstDay, days.length])
  const columns = { gridTemplateColumns: `${AXIS_COLUMN} repeat(${days.length}, minmax(0, 1fr))` }
  const nowMinutes = Math.floor((now - today) / 60_000)
  const showsToday = days.some((day) => sameDay(day, today))
  return (
    <div
      ref={scroller}
      className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto border-t border-border"
      data-meeting-calendar-grid=""
    >
      <div className="sticky top-0 z-20 grid border-b border-border bg-card" style={columns}>
        <div />
        {days.map((day) => (
          <DayHeading
            key={day}
            day={day}
            today={today}
            entries={entries}
            pickedId={pickedId}
            onPick={onPick}
          />
        ))}
      </div>
      <div
        className="relative grid"
        style={{ ...columns, gridTemplateRows: `repeat(${ROWS}, minmax(7px, auto))` }}
      >
        {days.map((day, index) =>
          // Under the hour lines, so they run on through today.
          sameDay(day, today) ? (
            <div
              key={day}
              aria-hidden
              className="row-span-full bg-[color-mix(in_srgb,var(--accent)_50%,var(--card))]"
              style={{ gridColumn: index + 2 }}
            />
          ) : null
        )}
        {Array.from({ length: 24 }, (_, hour) => {
          // The hour's own label gives way to the time now when the two would sit on each other.
          const underNow = showsToday && nowMinutes > hour * 60 - 10 && nowMinutes < hour * 60 + 26
          return (
            <div
              key={hour}
              ref={hour === FIRST_HOUR_SHOWN ? firstHour : undefined}
              className="pointer-events-none col-span-full border-t border-border pt-1 pl-3 text-xs leading-4 text-muted-foreground tabular-nums"
              style={{ gridRow: `${row(hour * 60)} / span ${60 / ROW_MINUTES}` }}
            >
              {underNow ? null : text.time(new Date(today).setHours(hour, 0, 0, 0))}
            </div>
          )
        })}
        {Array.from({ length: 24 }, (_, hour) => (
          <div
            key={hour}
            aria-hidden
            className="pointer-events-none col-start-2 -col-end-1 h-0 self-start border-t border-dashed border-border"
            style={{ gridRow: row(hour * 60 + 30) }}
          />
        ))}
        {showsToday && nowMinutes >= 0 && nowMinutes < 1440 ? (
          // Thin across the week, thick in today's column: a meeting going on now covers only the thick part.
          <div
            aria-hidden
            className="pointer-events-none col-start-2 -col-end-1 h-0 self-start border-t border-destructive"
            style={{ gridRow: row(nowMinutes) }}
          />
        ) : null}
        {showsToday && nowMinutes >= 0 && nowMinutes < 1440 ? (
          <div
            className="pointer-events-none z-10 col-start-1 flex h-0 items-center self-start pl-3 text-xs leading-4 font-medium text-destructive tabular-nums"
            style={{ gridRow: row(nowMinutes) }}
            data-meeting-calendar-now=""
          >
            {text.time(now)}
          </div>
        ) : null}
        {days.map((day, index) => (
          <div
            key={day}
            className={cn(
              'row-span-full grid grid-rows-subgrid border-l border-border',
              sameDay(day, today)
                ? '[--day-surface:color-mix(in_srgb,var(--accent)_50%,var(--card))]'
                : '[--day-surface:var(--card)]'
            )}
            style={{
              gridColumn: index + 2,
              gridTemplateColumns: `repeat(${LANE_TRACKS}, minmax(0, 1fr))`
            }}
          >
            {sameDay(day, today) && nowMinutes >= 0 && nowMinutes < 1440 ? (
              // The line passes under a block; the dot at the column's edge stays in sight over one.
              <>
                <div
                  aria-hidden
                  className="pointer-events-none col-span-full h-0 self-start border-t-2 border-destructive"
                  style={{ gridRow: row(nowMinutes) }}
                />
                <div
                  aria-hidden
                  className="pointer-events-none relative z-10 col-start-1 h-0 self-start"
                  style={{ gridRow: row(nowMinutes) }}
                >
                  <span className="absolute -top-0.5 -left-[3.5px] size-1.5 rounded-full bg-destructive" />
                </div>
              </>
            ) : null}
            {daySegments(entries, day).map(({ entry, from, to, lane, lanes }) => {
              const span = Math.max(1, Math.floor(LANE_TRACKS / lanes))
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={BLOCK_CLASS}
                  style={{
                    gridRow: `${row(from)} / ${Math.max(row(from) + 1, row(to - 1) + 1)}`,
                    gridColumn: `${Math.min(lane * span, LANE_TRACKS - 1) + 1} / span ${span}`
                  }}
                  data-meeting-calendar-entry={entry.id}
                  data-current={entry.id === pickedId}
                  aria-pressed={entry.id === pickedId}
                  onClick={() => onPick(entry.id)}
                >
                  <span className="max-w-full font-medium break-keep wrap-anywhere">
                    {entry.title}
                  </span>
                  <span className="flex max-w-full flex-wrap gap-x-1.5 text-muted-foreground tabular-nums">
                    <span className="max-w-full wrap-anywhere">
                      <span className="whitespace-nowrap">{text.time(entry.startsAt)}–</span>
                      <wbr />
                      {text.time(entry.endsAt)}
                    </span>
                    <EntryMark entry={entry} />
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
