import React, { useEffect } from 'react'
import { CalendarPlus, ChevronLeft } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TabsContent } from '@/components/ui/tabs'
import { RailPage, RailPageScroll } from '@/components/rail-page/RailPage'
import {
  HOME_BOARD_COLUMNS_CLASS,
  HOME_BOARD_PAGE_CLASS,
  HomeCard
} from '@/components/home/HomeCard'
import { HomePageHeading } from '@/components/home/HomeHeader'
import { useHomeBoard } from '@/components/home/use-home-board'
import { openMeetingBot, openScheduleForm } from './meeting-navigation'
import { isParticipant, meetingAccess } from './meeting-rules'
import { MeetingAgenda } from './MeetingAgenda'
import { MeetingCreateForm } from './MeetingCreateForm'
import { MeetingDetail } from './MeetingDetail'
import { MeetingList } from './MeetingList'
import { MeetingAgentCard, MeetingWaitingCard } from './MeetingsSideCards'
import { MeetingViewerMenu } from './MeetingViewerMenu'
import { resetSample } from '@/components/home/home-sample-reset'
import { useMeetings, type MeetingsPane } from './meetings-store'

const DATE_OPTIONS: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }
const PANES: MeetingsPane[] = ['upcoming', 'past', 'agenda']

/** Meetings as a board like Home: my meetings, what waits on me, and one meeting's page. */
export default function MeetingsPage(): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const { view, projects, real } = useHomeBoard()
  const meetings = useMeetings((state) => state.meetings)
  const tasks = useMeetings((state) => state.tasks)
  const viewerId = useMeetings((state) => state.viewerId)
  const selectedId = useMeetings((state) => state.selectedId)
  const pane = useMeetings((state) => state.pane)
  const composing = useMeetings((state) => state.composing)
  const day = useMeetings((state) => state.day)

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

  const select = (id: string | null): void => {
    useMeetings.setState({ selectedId: id, composing: null, focus: null, depth: 'brief' })
  }
  const mine = visible.filter((m) => isParticipant(m, viewerId))
  // Today's meetings that ended stay in the list, marked 종료.
  // A meeting with minutes is over: it is in 지난 회의 only, so the tab's number is the rows it shows.
  const upcoming = mine.filter((m) => !m.minutes).sort((a, b) => a.startsAt - b.startsAt)
  const past = visible.filter((m) => m.minutes).sort((a, b) => b.startsAt - a.startsAt)
  // The same 내 확인 필요 as Home's: one number, the same rows.
  const waiting = view.tasks.filter((task) => task.who === 'waiting' && !task.done)
  const setPane = (value: MeetingsPane): void => {
    useMeetings.setState({ pane: value })
  }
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
  const paneLabels: Record<MeetingsPane, string> = {
    upcoming: t('meetings.pane.upcoming', 'Coming up'),
    past: t('meetings.pane.past', 'Past'),
    agenda: t('meetings.pane.agenda', 'Schedule')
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
          ) : (
            <>
              <HomePageHeading
                title={t('meetings.title', 'Meetings')}
                line={uiDateTimeFormat(DATE_OPTIONS, intlLocale).format(day)}
              >
                {real ? null : <MeetingViewerMenu onReset={resetSample} />}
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
              <div className={HOME_BOARD_COLUMNS_CLASS}>
                <HomeCard
                  title={t('meetings.mine', 'My meetings')}
                  data-meeting-card="list"
                  tabs={{
                    label: t('meetings.mine', 'My meetings'),
                    value: pane,
                    onValueChange: (value) =>
                      setPane(PANES.find((key) => key === value) ?? 'upcoming'),
                    items: PANES.map((key) => ({
                      value: key,
                      label: paneLabels[key],
                      count:
                        key === 'agenda'
                          ? undefined
                          : key === 'upcoming'
                            ? upcoming.length
                            : past.length,
                      data: { 'data-meeting-pane': key }
                    }))
                  }}
                >
                  <TabsContent value={pane}>
                    {pane === 'agenda' ? (
                      <MeetingAgenda projects={projects} onSelect={select} />
                    ) : (
                      <MeetingList
                        meetings={pane === 'upcoming' ? upcoming : past}
                        markEnded={pane === 'upcoming'}
                        projects={projects}
                        onSelect={select}
                      />
                    )}
                  </TabsContent>
                </HomeCard>
                <div className="flex min-w-0 flex-col gap-4">
                  <MeetingWaitingCard rows={waiting} projects={projects} />
                  <MeetingAgentCard onOpen={openMeetingBot} />
                </div>
              </div>
            </>
          )}
        </div>
      </RailPageScroll>
    </RailPage>
  )
}
