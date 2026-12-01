import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/class-names'
import {
  calendarDays,
  shiftCalendar,
  type CalendarEntry,
  type CalendarView
} from './meeting-calendar-layout'
import { MonthGrid } from './MeetingCalendarMonth'
import { TimeGrid } from './MeetingCalendarTimeGrid'

const VIEWS: CalendarView[] = ['day', 'week', 'month']

/** The calendar card: the month's name, today and previous/next, the day | week | month switch, and the grid. */
export function MeetingCalendar({
  view,
  anchor,
  entries,
  today,
  now,
  pickedId,
  onPick,
  onChange,
  onToday,
  className
}: {
  view: CalendarView
  /** Any moment of the day, week or month shown. */
  anchor: number
  entries: readonly CalendarEntry[]
  today: number
  now: number
  pickedId: string | null
  onPick: (id: string) => void
  onChange: (next: { view: CalendarView; anchor: number }) => void
  /** 오늘: back to today, and to the next meeting. */
  onToday: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const days = calendarDays(view, anchor)
  const viewLabels: Record<CalendarView, string> = {
    day: t('meetings.calendar.day', 'Day'),
    week: t('meetings.calendar.week', 'Week'),
    month: t('meetings.calendar.month', 'Month')
  }
  const stepLabels: Record<CalendarView, [string, string]> = {
    day: [
      t('meetings.calendar.previousDay', 'Previous day'),
      t('meetings.calendar.nextDay', 'Next day')
    ],
    week: [
      t('meetings.agenda.previousWeek', 'Previous week'),
      t('meetings.agenda.nextWeek', 'Next week')
    ],
    month: [
      t('meetings.calendar.previousMonth', 'Previous month'),
      t('meetings.calendar.nextMonth', 'Next month')
    ]
  }
  const monthName = uiDateTimeFormat({ year: 'numeric', month: 'long' }, intlLocale)
  const [first, last] = view === 'month' ? [anchor, anchor] : [days[0]!, days.at(-1)!]
  const sameYear = new Date(first).getFullYear() === new Date(last).getFullYear()
  const title =
    sameYear && new Date(first).getMonth() === new Date(last).getMonth()
      ? monthName.format(first)
      : `${monthName.format(first)} – ${(sameYear ? uiDateTimeFormat({ month: 'long' }, intlLocale) : monthName).format(last)}`
  return (
    <Card
      size="board"
      className={cn('flex min-w-0 flex-col overflow-hidden', className)}
      data-meeting-card="calendar"
      data-meeting-calendar-view={view}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5">
        {/* Wide enough for a week over two months, so the buttons beside it never move. */}
        <h2 className="min-w-40 text-sm leading-5 font-semibold text-foreground tabular-nums">
          {title}
        </h2>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={stepLabels[view][0]}
            onClick={() => onChange({ view, anchor: shiftCalendar(view, anchor, -1) })}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            data-meeting-calendar-today=""
            onClick={onToday}
          >
            {t('meetings.day.today', 'Today')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={stepLabels[view][1]}
            onClick={() => onChange({ view, anchor: shiftCalendar(view, anchor, 1) })}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <ToggleGroup
          type="single"
          variant="segmented-pill"
          size="xs"
          spacing={0.5}
          className="ml-auto"
          value={view}
          // Radix clears the value when the pressed item is pressed again; one view stays chosen.
          onValueChange={(value) => {
            const next = VIEWS.find((key) => key === value)
            if (next) {
              onChange({ view: next, anchor })
            }
          }}
          aria-label={t('meetings.calendar.view', 'Calendar range')}
        >
          {VIEWS.map((key) => (
            <ToggleGroupItem key={key} value={key} data-meeting-calendar-switch={key}>
              {viewLabels[key]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {view === 'month' ? (
        <MonthGrid
          days={days}
          anchor={anchor}
          entries={entries}
          today={today}
          now={now}
          pickedId={pickedId}
          onPick={onPick}
        />
      ) : (
        <TimeGrid
          days={days}
          entries={entries}
          today={today}
          now={now}
          pickedId={pickedId}
          onPick={onPick}
        />
      )}
    </Card>
  )
}
