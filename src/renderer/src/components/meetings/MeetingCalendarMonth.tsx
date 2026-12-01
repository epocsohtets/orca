import React from 'react'
import { useIntlLocale } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { cn } from '@/lib/class-names'
import { startsOnDay, type CalendarEntry } from './meeting-calendar-layout'
import { BLOCK_CLASS, EntryMark } from './MeetingCalendarBlock'
import { useMeetingText } from './MeetingParts'
import { sameDay } from './meeting-schedule'

/** A month as weeks: each day lists its meetings by start time. */
export function MonthGrid({
  days,
  anchor,
  entries,
  today,
  pickedId,
  onPick
}: {
  days: readonly number[]
  anchor: number
  entries: readonly CalendarEntry[]
  today: number
  pickedId: string | null
  onPick: (id: string) => void
}): React.JSX.Element {
  const text = useMeetingText()
  const intlLocale = useIntlLocale()
  const month = new Date(anchor).getMonth()
  return (
    <div
      className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto border-t border-border"
      data-meeting-calendar-grid=""
    >
      <div className="sticky top-0 z-20 grid grid-cols-7 bg-card">
        {days.slice(0, 7).map((day) => (
          <div
            key={day}
            className="border-l border-border px-1.5 py-2 text-xs leading-5 text-muted-foreground first:border-l-0"
          >
            {uiDateTimeFormat({ weekday: 'short' }, intlLocale).format(day)}
          </div>
        ))}
      </div>
      <div className="grid min-h-[calc(100%-2.25rem)] auto-rows-[minmax(6rem,1fr)] grid-cols-7">
        {days.map((day, index) => {
          const isToday = sameDay(day, today)
          return (
            <div
              key={day}
              className={cn(
                'flex min-w-0 flex-col gap-1 border-t border-l border-border p-1.5',
                index % 7 === 0 && 'border-l-0',
                isToday && 'bg-[color-mix(in_srgb,var(--accent)_50%,var(--card))]'
              )}
              data-meeting-calendar-day={isToday ? 'today' : ''}
              aria-current={isToday ? 'date' : undefined}
            >
              <span
                className={cn(
                  'flex h-5 min-w-5 items-center justify-center self-start rounded-full px-1 text-xs leading-5 tabular-nums',
                  isToday
                    ? 'bg-foreground font-medium text-background'
                    : new Date(day).getMonth() === month
                      ? 'text-foreground'
                      : 'text-muted-foreground'
                )}
              >
                {new Date(day).getDate()}
              </span>
              {entries
                .filter((entry) => startsOnDay(entry, day))
                .map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`${BLOCK_CLASS} self-stretch`}
                    data-meeting-calendar-entry={entry.id}
                    data-current={entry.id === pickedId}
                    aria-pressed={entry.id === pickedId}
                    onClick={() => onPick(entry.id)}
                  >
                    <span className="max-w-full break-keep wrap-anywhere">
                      {entry.allDay || entry.startsAt < day ? null : (
                        <span className="mr-1 text-muted-foreground tabular-nums">
                          {text.time(entry.startsAt)}
                        </span>
                      )}
                      {entry.title}
                    </span>
                    <EntryMark entry={entry} />
                  </button>
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
