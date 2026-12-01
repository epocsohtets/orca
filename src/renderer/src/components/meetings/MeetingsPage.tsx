import React, { useEffect, useState } from 'react'
import { CalendarPlus, ChevronLeft } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { RailPage, RailPageScroll } from '@/components/rail-page/RailPage'
import { HOME_BOARD_PAGE_CLASS } from '@/components/home/HomeCard'
import { HomePageHeading } from '@/components/home/HomeHeader'
import { useHomeBoard } from '@/components/home/use-home-board'
import { useNow } from '@/lib/window-activity/use-now'
import { openScheduleForm } from './meeting-navigation'
import { meetingAccess } from './meeting-rules'
import { addDays } from './meeting-schedule'
import {
  calendarDays,
  calendarEntries,
  nextUpcoming,
  type CalendarView
} from './meeting-calendar-layout'
import { MeetingCalendar } from './MeetingCalendar'
import { MeetingInfoCard, MeetingNextCard } from './MeetingCalendarPanel'
import { MeetingCreateForm } from './MeetingCreateForm'
import { MeetingDetail } from './MeetingDetail'
import { MeetingFinder } from './MeetingFinder'
import { MeetingViewerMenu } from './MeetingViewerMenu'
import { resetSample } from '@/components/home/home-sample-reset'
import { scenarioNow, useMeetings } from './meetings-store'
import { useInaxCalendarEvents } from './use-inax-calendar-events'

/** Meetings on a calendar, the next and the picked meeting beside it; a meeting's own page and the form replace it. */
export default function MeetingsPage(): React.JSX.Element {
  const t = useTranslate()
  const { projects, real } = useHomeBoard()
  const meetings = useMeetings((state) => state.meetings)
  const tasks = useMeetings((state) => state.tasks)
  const viewerId = useMeetings((state) => state.viewerId)
  const selectedId = useMeetings((state) => state.selectedId)
  const composing = useMeetings((state) => state.composing)
  const day = useMeetings((state) => state.day)
  // Kept while a meeting's own page or the form is open, so the way back lands where it left.
  const [calendar, setCalendar] = useState<{ view: CalendarView; anchor: number }>({
    view: 'week',
    anchor: day
  })
  const [pickedId, setPickedId] = useState<string | null>(null)
  useNow(60_000)
  const now = scenarioNow()

  const visible = meetings.filter((m) => meetingAccess(m, viewerId, tasks) !== 'none')
  const selected = visible.find((m) => m.id === selectedId) ?? null
  const screen = composing ? 'create' : selected ? `meeting:${selected.id}` : 'index'
  useEffect(() => {
    // Each screen starts at its own name: the keyboard and the scroll go there.
    const heading = document.querySelector<HTMLElement>('[data-meetings-page] [data-page-heading]')
    heading?.scrollIntoView({ block: 'nearest' })
    if (screen !== 'index' && !composing) {
      heading?.focus({ preventScroll: true })
    }
  }, [screen, composing])
  // The meeting whose page is open is the one picked on the calendar behind it.
  const openId = selected?.id
  const openStartsAt = selected?.startsAt
  useEffect(() => {
    if (openId !== undefined && openStartsAt !== undefined) {
      setPickedId(openId)
      setCalendar((current) => ({ ...current, anchor: openStartsAt }))
    }
  }, [openId, openStartsAt])

  const select = (id: string | null): void => {
    useMeetings.setState({ selectedId: id, composing: null, focus: null, depth: 'brief' })
  }
  const days = calendarDays(calendar.view, calendar.anchor)
  const shownEvents = useInaxCalendarEvents(days[0]!, addDays(days.at(-1)!, 1))
  // The next meeting may be past the days shown.
  const comingEvents = useInaxCalendarEvents(day, addDays(day, 14))
  const events = [...new Map([...comingEvents, ...shownEvents].map((e) => [e.id, e])).values()]
  const entries = calendarEntries(visible, events)
  const next = nextUpcoming(entries, now)
  const picked = entries.find((entry) => entry.id === pickedId) ?? next
  const createLabel = t('meetings.schedule', 'New meeting')
  const back = (
    <Button
      type="button"
      variant="ghost-muted"
      size="xs"
      className="-ml-2"
      data-meeting-back=""
      onClick={() => select(null)}
    >
      <ChevronLeft aria-hidden />
      {t('meetings.title', 'Meetings')}
    </Button>
  )
  return (
    <RailPage as="main" data-meetings-page="" data-meetings-screen={screen}>
      <RailPageScroll className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        {/* Why pb-24: the last row scrolls clear of the floating panel toggle. The calendar takes the whole window instead: its days need the width. */}
        <div
          className={
            screen === 'index'
              ? `${HOME_BOARD_PAGE_CLASS} h-full max-w-none! pb-6!`
              : HOME_BOARD_PAGE_CLASS
          }
        >
          {composing ? (
            <>
              <HomePageHeading title={createLabel} before={back} />
              {/* No card title: the page heading above already names it 「새 회의」. */}
              <Card size="board" data-meeting-card="create">
                <div className="px-4 py-4">
                  <MeetingCreateForm
                    key={composing.conversationId ?? 'blank'}
                    composing={composing}
                    onCancel={() => useMeetings.setState({ composing: null })}
                  />
                </div>
              </Card>
            </>
          ) : selected ? (
            <MeetingDetail key={selected.id} meeting={selected} projects={projects} before={back} />
          ) : (
            <>
              <HomePageHeading title={t('meetings.title', 'Meetings')}>
                {real ? null : <MeetingViewerMenu onReset={resetSample} />}
                <MeetingFinder
                  meetings={visible}
                  onPick={(meeting) => {
                    setPickedId(meeting.id)
                    setCalendar((current) => ({ ...current, anchor: meeting.startsAt }))
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  data-meeting-create=""
                  onClick={() => openScheduleForm(null)}
                >
                  <CalendarPlus aria-hidden />
                  {createLabel}
                </Button>
              </HomePageHeading>
              {/* Beside each other the calendar fills the window and scrolls inside; stacked, the page scrolls. The panel's
                  last card scrolls clear of the floating panel toggle. */}
              <div className="grid gap-4 @min-[72rem]/board-page:min-h-0 @min-[72rem]/board-page:flex-1 @min-[72rem]/board-page:grid-cols-[minmax(0,1fr)_21rem] @min-[72rem]/board-page:grid-rows-[minmax(0,1fr)]">
                <MeetingCalendar
                  className="h-[40rem] @min-[72rem]/board-page:h-auto"
                  view={calendar.view}
                  anchor={calendar.anchor}
                  entries={entries}
                  today={day}
                  now={now}
                  pickedId={picked?.id ?? null}
                  onPick={setPickedId}
                  onChange={setCalendar}
                />
                <div
                  className="scrollbar-sleek flex min-w-0 flex-col gap-4 @min-[72rem]/board-page:min-h-0 @min-[72rem]/board-page:overflow-y-auto @min-[72rem]/board-page:pb-16"
                  data-meeting-panel=""
                >
                  <MeetingNextCard entry={next} />
                  <MeetingInfoCard
                    entry={picked}
                    repeatsNext={picked?.id === next?.id}
                    projects={projects}
                    onOpen={select}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </RailPageScroll>
    </RailPage>
  )
}
