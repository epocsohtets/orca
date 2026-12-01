import React from 'react'
import { Circle, ListChecks, MessageSquare, Square } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { HOME_FOCUS_RING_CLASS, HOME_META_CLASS, HomeCard } from '@/components/home/HomeCard'
import { formatHomeDuration } from '@/components/home/home-day'
import type { HomeProjectId } from '@/components/home/home-board'
import type { HomeProject } from '@/components/home/home-board-mock'
import { openMailDraft } from '@/components/mail/MailDraftSheet'
import { chatConversation, openChatConversation } from '@/components/sidebar-chat/chat-workspace'
import { openInaxTask } from '@/components/task-page/inax/inax-source-selection'
import type { CalendarEntry } from './meeting-calendar-layout'
import { meetingMinutesMail } from './meeting-mail'
import { invitedToAnswer, meetingAccess } from './meeting-rules'
import { MeetingAnswerMenu } from './MeetingAnswerMenu'
import { MeetingMaterialList } from './MeetingMaterialsField'
import { useMeetingText } from './MeetingParts'
import { MeetingPersonChip } from './MeetingPeoplePicker'
import { endRecording, useElapsedSeconds } from './MeetingRecordingCard'
import type { Meeting } from './meeting-types'
import { startRecording, useMeetings } from './meetings-store'

const TITLE_CLASS = 'text-[13px] leading-5 font-medium break-keep wrap-anywhere text-foreground'
const LINE_CLASS =
  'border-t border-border py-2 text-[13px] leading-5 break-keep wrap-anywhere text-foreground'

/** A meeting's name over its date and time; the length follows the time. */
function EntryHeading({ entry }: { entry: CalendarEntry }): React.JSX.Element {
  const t = useTranslate()
  const text = useMeetingText()
  const length = formatHomeDuration(Math.round((entry.endsAt - entry.startsAt) / 60_000), {
    hours: (count) => t('home.day.hours', '{{count}} hr', { count }),
    minutes: (count) => t('home.day.minutes', '{{count}} min', { count })
  })
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className={TITLE_CLASS}>{entry.title}</p>
      <p className={`${HOME_META_CLASS} tabular-nums`}>
        {entry.allDay
          ? `${text.day(entry.startsAt)} · ${t('home.upcoming.allDay', 'All day')}`
          : [text.whenWithWeekday(entry), length, entry.place].filter(Boolean).join(' · ')}
      </p>
    </div>
  )
}

function Lines({ lines }: { lines: readonly string[] }): React.JSX.Element | null {
  return lines.length === 0 ? null : (
    <ul>
      {lines.map((line, index) => (
        <li key={`${index}:${line}`} className={LINE_CLASS}>
          {line}
        </li>
      ))}
    </ul>
  )
}

const outlineLines = (meeting: Meeting | null): string[] =>
  meeting?.outline ? meeting.outline.split('\n').filter(Boolean) : []

/** The next meeting to come: what it is, when, and what its host put in to read before it. */
export function MeetingNextCard({ entry }: { entry: CalendarEntry | null }): React.JSX.Element {
  const t = useTranslate()
  return (
    <HomeCard title={t('meetings.calendar.next', 'Next meeting')} data-meeting-card="next">
      {entry ? (
        <div className="flex flex-col gap-3 px-4" data-meeting-next={entry.id}>
          <EntryHeading entry={entry} />
          <Lines lines={outlineLines(entry.meeting)} />
          <MeetingMaterialList materials={entry.meeting?.materials ?? []} />
        </div>
      ) : null}
    </HomeCard>
  )
}

/** The recording, as the meeting's own page starts and ends it. */
function RecordingControl({ meeting }: { meeting: Meeting }): React.JSX.Element | null {
  const t = useTranslate()
  const text = useMeetingText()
  const viewerId = useMeetings((state) => state.viewerId)
  const elapsed = useElapsedSeconds(meeting.recordingStartedAt)
  const isHost = meeting.hostId === viewerId
  if (meeting.recordingStartedAt === null) {
    return isHost && !meeting.minutes ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-meeting-record="start"
        onClick={() => startRecording(meeting.id)}
      >
        <Circle className="size-3 fill-current" aria-hidden />
        {t('meetings.recording.start', 'Start recording')}
      </Button>
    ) : null
  }
  return (
    <>
      <p className="flex items-center gap-2 text-[13px] leading-5 text-foreground" role="status">
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse"
        />
        {t('meetings.recording.on', 'Recording')}
        <span role="timer" className="tabular-nums">
          {text.elapsed(elapsed)}
        </span>
      </p>
      {isHost ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-meeting-record="stop"
          onClick={() => endRecording(t, meeting.id)}
        >
          <Square className="size-3 fill-current" aria-hidden />
          {t('meetings.recording.stop', 'End recording')}
        </Button>
      ) : null}
    </>
  )
}

function MeetingInfo({
  meeting,
  projects,
  notes
}: {
  meeting: Meeting
  projects: Record<HomeProjectId, HomeProject>
  notes: readonly string[]
}): React.JSX.Element {
  const t = useTranslate()
  const viewerId = useMeetings((state) => state.viewerId)
  const tasks = useMeetings((state) => state.tasks)
  const full = meetingAccess(meeting, viewerId, tasks) === 'full'
  const before = !meeting.minutes && meeting.recordingStartedAt === null
  const answer = (id: string): string =>
    meeting.responses[id] === 'yes'
      ? t('meetings.response.yes', 'Coming')
      : meeting.responses[id] === 'no'
        ? t('meetings.response.no', 'Not coming')
        : t('meetings.response.none', 'Not answered')
  const project = meeting.project && projects[meeting.project]
  const origin = full ? chatConversation(meeting.originConversationId) : undefined
  const { task, minutes } = meeting
  return (
    <>
      <ul
        aria-label={t('meetings.detail.attendees', 'People')}
        className="flex flex-wrap gap-1.5"
        data-meeting-people=""
      >
        <li className="flex">
          <MeetingPersonChip personId={meeting.hostId} tag={t('meetings.detail.host', 'Host')} />
        </li>
        {meeting.attendeeIds.map((id) => (
          <li key={id} className="flex">
            <MeetingPersonChip personId={id} tag={before ? answer(id) : undefined} />
          </li>
        ))}
      </ul>
      {task || project || origin ? (
        <ul data-meeting-links="">
          {task ? (
            <li className="border-t border-border">
              <button
                type="button"
                className={`${HOME_FOCUS_RING_CLASS} -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-accent motion-reduce:transition-none`}
                data-meeting-linked-task={task.id}
                onClick={() => openInaxTask(task.id)}
              >
                <ListChecks aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-[13px] leading-5 break-keep wrap-anywhere text-foreground">
                    {task.title}
                  </span>
                  {task.orgTask ? (
                    <span className={`${HOME_META_CLASS} break-keep wrap-anywhere`}>
                      {task.orgTask}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ) : null}
          {project ? (
            <li className="flex min-h-9 items-center gap-2 border-t border-border text-[13px] leading-5 text-foreground">
              <span className="sr-only">{t('taskLoop.detail.project', 'Project')}</span>
              <span className="flex size-4 shrink-0 items-center justify-center">
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: project.color }}
                />
              </span>
              {project.name}
            </li>
          ) : null}
          {origin ? (
            <li className="flex min-h-9 items-center border-t border-border text-[13px] leading-5">
              <Button
                type="button"
                variant="link"
                size="inlineInherit"
                aria-label={t('meetings.detail.originChat', 'Chat “{{name}}”', {
                  name: origin.name
                })}
                data-meeting-origin=""
                onClick={() => void openChatConversation(origin.id)}
              >
                <MessageSquare aria-hidden className="size-4" />
                {origin.name}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
      <Lines lines={notes} />
      <div className="flex flex-wrap items-center gap-2 empty:hidden" data-meeting-actions="">
        <RecordingControl meeting={meeting} />
        {invitedToAnswer(meeting, viewerId) ? <MeetingAnswerMenu meetingId={meeting.id} /> : null}
        {full && minutes ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-meeting-mail=""
            onClick={() => openMailDraft(meetingMinutesMail(t, meeting, minutes, viewerId))}
          >
            {t('mail.draft.title', 'Mail')}
          </Button>
        ) : null}
      </div>
    </>
  )
}

/** The meeting picked on the calendar: who hosts it and who comes, what it is linked to, what it left. */
export function MeetingInfoCard({
  entry,
  repeatsNext,
  projects,
  onOpen
}: {
  entry: CalendarEntry | null
  /** The card above already shows this meeting's outline. */
  repeatsNext: boolean
  projects: Record<HomeProjectId, HomeProject>
  onOpen: (meetingId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const meeting = entry?.meeting ?? null
  return (
    <HomeCard
      title={t('meetings.calendar.info', 'Meeting details')}
      data-meeting-card="info"
      action={
        meeting ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            data-meeting-open={meeting.id}
            onClick={() => onOpen(meeting.id)}
          >
            {meeting.minutes
              ? t('meetings.bot.openMinutes', 'Open the minutes')
              : t('meetings.chat.open', 'Open the meeting')}
          </Button>
        ) : null
      }
    >
      {entry ? (
        <div className="flex flex-col gap-3 px-4" data-meeting-info={entry.id}>
          <EntryHeading entry={entry} />
          {meeting ? (
            <MeetingInfo
              meeting={meeting}
              projects={projects}
              notes={
                meeting.minutes ? meeting.minutes.summary : repeatsNext ? [] : outlineLines(meeting)
              }
            />
          ) : null}
        </div>
      ) : null}
    </HomeCard>
  )
}
