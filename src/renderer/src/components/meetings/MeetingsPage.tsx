import React, { useEffect, useState } from 'react'
import { CalendarPlus, ChevronLeft } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { RAIL_PAGE_GUTTER_X, RailPage, RailPageScroll } from '@/components/rail-page/RailPage'
import { RailPageBand } from '@/components/rail-page/RailPageHeader'
import { HOME_BOARD_PAGE_CLASS, HOME_BOARD_SCOPE_CLASS } from '@/components/home/HomeCard'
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
import { MeetingInfoCard } from './MeetingCalendarPanel'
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
  // Kept while a meeting's own page or the form is open, so the way back lands where it left. Nothing picked is
  // the next meeting picked: the page opens on it.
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
  const pickMeeting = (meeting: { id: string; startsAt: number }): void => {
    setPickedId(meeting.id)
    setCalendar((current) => ({ ...current, anchor: meeting.startsAt }))
  }
  if (screen === 'index') {
    return (
      <RailPage
        as="main"
        className={HOME_BOARD_SCOPE_CLASS}
        data-meetings-page=""
        data-meetings-screen={screen}
      >
        {/* The same band as Tasks: the title at its place, the page's actions at the right end, a rule under it. */}
        <RailPageBand>
          <h1
            data-page-heading=""
            className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight"
          >
            {t('meetings.title', 'Meetings')}
          </h1>
          {real ? null : <MeetingViewerMenu onReset={resetSample} />}
          <MeetingFinder meetings={visible} onPick={pickMeeting} />
          <Button
            type="button"
            size="sm"
            data-meeting-create=""
            onClick={() => openScheduleForm(null)}
          >
            <CalendarPlus aria-hidden />
            {createLabel}
          </Button>
        </RailPageBand>
        <RailPageScroll
          className={`scrollbar-sleek min-h-0 flex-1 overflow-y-auto py-4 ${RAIL_PAGE_GUTTER_X}`}
        >
          {/* Beside each other the calendar fills the window and scrolls inside; on a very narrow page the card goes
              under it and the page scrolls. The card scrolls clear of the floating panel toggle. */}
          <div className="grid gap-4 @min-[52rem]/rail-page:h-full @min-[52rem]/rail-page:grid-cols-[minmax(0,1fr)_17rem] @min-[52rem]/rail-page:grid-rows-[minmax(0,1fr)] @min-[72rem]/rail-page:grid-cols-[minmax(0,1fr)_21rem]">
            <MeetingCalendar
              className="h-[40rem] @min-[52rem]/rail-page:h-auto"
              view={calendar.view}
              anchor={calendar.anchor}
              entries={entries}
              today={day}
              now={now}
              pickedId={picked?.id ?? null}
              onPick={setPickedId}
              onChange={setCalendar}
              onToday={() => {
                // Back to where the page opens: today, with the next meeting picked.
                setPickedId(null)
                setCalendar((current) => ({ ...current, anchor: day }))
              }}
            />
            <div
              className="scrollbar-sleek flex min-w-0 flex-col @min-[52rem]/rail-page:min-h-0 @min-[52rem]/rail-page:overflow-y-auto @min-[52rem]/rail-page:pb-16"
              data-meeting-panel=""
            >
              <MeetingInfoCard entry={picked} projects={projects} onOpen={select} />
            </div>
          </div>
        </RailPageScroll>
      </RailPage>
    )
  }
  return (
    <RailPage as="main" data-meetings-page="" data-meetings-screen={screen}>
      <RailPageScroll className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        {/* Why pb-24: the last row scrolls clear of the floating panel toggle. */}
        <div className={HOME_BOARD_PAGE_CLASS}>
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
          ) : null}
        </div>
      </RailPageScroll>
    </RailPage>
  )
}
