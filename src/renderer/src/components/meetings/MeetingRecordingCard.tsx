import React, { useEffect, useState } from 'react'
import { Circle, Square } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { HOME_META_CLASS, HomeCard } from '@/components/home/HomeCard'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useMeetingText } from './MeetingParts'
import type { Meeting } from './meeting-types'
import { startRecording, stopRecording, useMeetings } from './meetings-store'
import { openMailDraft } from '@/components/mail/MailDraftSheet'
import { meetingMinutesMail } from './meeting-mail'

/** Seconds since `startedAt`, ticking while the window can be seen. */
export function useElapsedSeconds(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt === null) {
      return
    }
    setNow(Date.now())
    // The timer is the feature, but it has nothing to draw while the window is hidden.
    return installWindowVisibilityInterval({ run: () => setNow(Date.now()), intervalMs: 1000 })
  }, [startedAt])
  return startedAt === null ? 0 : (now - startedAt) / 1000
}

/** Before the minutes exist: the recording, which only the host starts and ends. */
export function MeetingRecordingCard({
  meeting,
  isHost
}: {
  meeting: Meeting
  isHost: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const text = useMeetingText()
  const elapsed = useElapsedSeconds(meeting.recordingStartedAt)
  const recording = meeting.recordingStartedAt !== null
  const people = meeting.attendeeIds.length + 1
  // An attendee before the recording has nothing to do with it: no card, not an empty one.
  if (!isHost && !recording) {
    return null
  }
  return (
    <HomeCard
      title={t('meetings.recording.card', 'Recording')}
      data-meeting-card="recording"
      data-meeting-recorder={recording ? 'recording' : 'idle'}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          {recording ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1" role="status">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse"
              />
              <span className="text-[13px] leading-5 text-foreground">
                {t('meetings.recording.on', 'Recording')}
              </span>
              <span
                role="timer"
                className="text-[22px] leading-[26px] font-semibold text-foreground tabular-nums"
              >
                {text.elapsed(elapsed)}
              </span>
            </p>
          ) : null}
          <p className={HOME_META_CLASS}>
            {recording
              ? t(
                  'meetings.recording.everyoneSees',
                  'All {{count}} people in the meeting see this.',
                  {
                    count: people
                  }
                )
              : null}
          </p>
        </div>
        {isHost && !recording ? (
          <Button
            type="button"
            size="sm"
            data-meeting-record="start"
            onClick={() => startRecording(meeting.id)}
          >
            <Circle className="size-3 fill-current" aria-hidden />
            {t('meetings.recording.start', 'Start recording')}
          </Button>
        ) : null}
        {isHost && recording ? (
          <Button
            type="button"
            size="sm"
            data-meeting-record="stop"
            onClick={() => {
              stopRecording(meeting.id)
              // The minutes go out only as a mail the host opens in Outlook and sends there.
              const { meetings, viewerId } = useMeetings.getState()
              const ended = meetings.find((entry) => entry.id === meeting.id)
              if (ended?.minutes) {
                openMailDraft(meetingMinutesMail(t, ended, ended.minutes, viewerId))
              }
            }}
          >
            <Square className="size-3 fill-current" aria-hidden />
            {t('meetings.recording.stop', 'End recording')}
          </Button>
        ) : null}
      </div>
    </HomeCard>
  )
}
