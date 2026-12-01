import { useEffect, useState, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useInaxMockAccount } from '@/lib/inax-mock-account'
import { useInaxStore } from '@/lib/inax/inax-store'
import { inaxHomeTasks } from './home-inax-tasks'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useNow } from '@/lib/window-activity/use-now'
import { homeLoopPhase } from './home-task-loop'
import { useHomeBoardStore } from './home-board-store'
import { isScheduledMeeting, useMeetings } from '@/components/meetings/meetings-store'
import './home-meeting-task-sync'
import { buildHomeProjects } from './home-board-mock'
import { buildHomeBoardView } from './home-board-view'
import {
  HOME_PREVIEW_MINUTES,
  formatHomeDuration,
  homePhaseForMinutes,
  homeSampleDay,
  homeSampleMoment,
  type HomePhase
} from './home-day'

/** The demo menu's pretend time of day, for every screen of the sample at once. */
export const useHomePreview = create<{ preview: 'auto' | HomePhase }>(() => ({ preview: 'auto' }))

/** The sample board as it stands now, for Home and for the inAX task screens: one world, one store. */
export function useHomeBoard() {
  const preview = useHomePreview((state) => state.preview)
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const mockSignedIn = useInaxMockAccount((state) => state.signedIn)
  const inaxTasks = useInaxStore((state) => state.tasks)
  const inaxComments = useInaxStore((state) => state.comments)
  const inaxFeed = useInaxStore((state) => state.feed)
  // Signed in to inAX, its tasks replace the sample; the sample stays for the demo when not.
  const real = useInaxStore((state) => state.connection === 'signedIn')
  const signedIn = real || mockSignedIn
  const myApps = useAppStore((s) => s.settings?.myApps)
  // The whole mock board is one small object, read as it is.
  const board = useSyncExternalStore(useHomeBoardStore.subscribe, useHomeBoardStore.getState)
  const viewerId = useMeetings((state) => state.viewerId)
  const meetings = useMeetings((state) => state.meetings)
  const meetingTasks = useMeetings((state) => state.tasks)
  // Read once per mount: the page shows a snapshot of the day.
  const [mountedAt] = useState(() => Date.now())
  const [now, setNow] = useState(mountedAt)
  const working = Object.values(board.loops).some((loop) => homeLoopPhase(loop, now) === 'working')
  useEffect(() => {
    if (!working) {
      return
    }
    // The scripted agent's steps arrive on the real clock; the tick stops when no agent is working.
    return installWindowVisibilityInterval({ run: () => setNow(Date.now()), intervalMs: 1000 })
  }, [working])

  // One clock for the whole board: the sample day's, also at night and on a weekend; signed in to inAX, today's,
  // live: the panel stays mounted all day, and a clock read once kept yesterday as "today" past midnight.
  const tick = useNow(60_000, real)
  const liveNow = Math.max(tick, mountedAt)
  const sampleDay = real ? new Date(liveNow).setHours(0, 0, 0, 0) : homeSampleDay(mountedAt)
  const minutes = real
    ? Math.floor((liveNow - sampleDay) / 60_000)
    : preview === 'auto'
      ? Math.floor((homeSampleMoment(mountedAt) - sampleDay) / 60_000)
      : HOME_PREVIEW_MINUTES[preview]
  const phase = homePhaseForMinutes(minutes)
  const duration = (value: number): string =>
    formatHomeDuration(value, {
      hours: (count) => t('home.day.hours', '{{count}} hr', { count }),
      minutes: (count) => t('home.day.minutes', '{{count}} min', { count })
    })
  const app = myApps?.find((entry) => !entry.paused)?.name
  const view = buildHomeBoardView(t, {
    board,
    minutes,
    now,
    phase,
    sampleDay,
    intlLocale,
    signedIn,
    app,
    duration,
    // Signed in to inAX, the seeded sample meetings are not on Home; the ones I made are.
    meetings: real
      ? {
          viewerId,
          meetings: meetings.filter((meeting) => isScheduledMeeting(meeting.id)),
          // A follow-up that is a task I already had is that task's own row on Home, not a second one.
          tasks: meetingTasks.filter(
            (task) =>
              isScheduledMeeting(task.meetingId) &&
              !(typeof task.inax === 'object' && task.inax.existing)
          )
        }
      : { viewerId, meetings, tasks: meetingTasks },
    inaxTasks: real
      ? inaxHomeTasks(t, intlLocale, {
          tasks: inaxTasks ?? [],
          comments: inaxComments,
          board,
          today: new Date(now).setHours(0, 0, 0, 0)
        })
      : null,
    inaxFeed
  })
  return {
    board,
    view,
    viewerId,
    projects: buildHomeProjects(t),
    signedIn,
    real,
    myApps,
    app,
    phase,
    // Signed in to inAX, 오늘 업무 정리 opens at any hour; the sample keeps its evening.
    dayEndOpen: phase === 'evening' || real,
    sampleDay,
    duration,
    now,
    minutes
  }
}
