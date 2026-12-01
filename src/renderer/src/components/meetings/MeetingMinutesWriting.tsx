import React, { useEffect } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { HOME_GROUP_CLASS, HomeCard } from '@/components/home/HomeCard'
import { partialJsonStrings } from '@/lib/work-text/partial-json-text'
import { workTextFailureText } from '@/lib/work-text/work-text-failure-text'
import { useMeetingWritingProgress } from './meeting-minutes-writing'
import { MeetingTranscript } from './MeetingTranscript'
import type { Meeting, MeetingTurn } from './meeting-types'
import { writeMinutes } from './meeting-recording-end'

/**
 * A meeting's minutes while they are written: the remarks as they arrive, then the topics of the summary. When
 * the writing stopped, why, and a way to try again; nothing is written in its place.
 */
export function MeetingMinutesWriting({ meeting }: { meeting: Meeting }): React.JSX.Element {
  const t = useTranslate()
  const progress = useMeetingWritingProgress((state) => state[meeting.id])
  const failed = meeting.writing?.failed
  // Minutes lost to a reload while they were being written are written again.
  useEffect(() => {
    if (!failed) {
      void writeMinutes(meeting.id)
    }
  }, [meeting.id, failed])
  const speakers =
    progress?.stage === 'discussion'
      ? partialJsonStrings(progress.raw, 'transcript', 'speakerId')
      : []
  const remarks =
    progress?.stage === 'discussion'
      ? partialJsonStrings(progress.raw, 'transcript', 'text').map((text, index) => ({
          speakerId: speakers[index] ?? '',
          text
        }))
      : (meeting.writing?.transcript ?? [])
  const seconds = (meeting.endsAt - meeting.startsAt) / 1000
  const turns: MeetingTurn[] = remarks.map((turn, index) => ({
    id: `t${index + 1}`,
    at: Math.floor((index / Math.max(remarks.length, 1)) * seconds),
    ...turn
  }))
  const topics =
    progress?.stage === 'minutes' ? partialJsonStrings(progress.raw, 'topics', 'title') : []
  return (
    <HomeCard title={t('meetings.minutes.card', 'Minutes')} data-meeting-card="minutes-writing">
      <div className="flex flex-col gap-2" aria-busy={!failed}>
        {failed ? (
          <div
            className="flex flex-wrap items-center gap-3 px-4"
            data-meeting-writing-failed={failed}
          >
            <p className="min-w-0 flex-1 text-[13px] leading-5 text-foreground" role="alert">
              {workTextFailureText(t, failed, 'minutes')}
            </p>
            {/* What failed the check, as it was written: the phrase itself, not a sentence about it. */}
            {meeting.writing?.failedQuote ? (
              <q
                className="max-w-64 truncate rounded-md bg-muted px-1.5 text-xs leading-5 text-foreground"
                data-meeting-writing-failed-quote=""
              >
                {meeting.writing.failedQuote}
              </q>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void writeMinutes(meeting.id)}
            >
              {t('taskLoop.chat.retry', 'Try again')}
            </Button>
          </div>
        ) : null}
        {topics.length > 0 ? (
          <section aria-label={t('meetings.minutes.summary', 'Summary')}>
            <h3 className={HOME_GROUP_CLASS}>{t('meetings.minutes.summary', 'Summary')}</h3>
            <ul className="mx-4">
              {topics.map((topic) => (
                <li
                  key={topic}
                  className="flex min-h-9 items-center border-t border-border text-[13px] leading-5 text-foreground"
                >
                  {topic}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {/* Stopped before a word of it was written, the transcript has no heading to stand under. */}
        {failed && turns.length === 0 ? null : (
          <section aria-label={t('meetings.minutes.full', 'Transcript')}>
            <h3 className={HOME_GROUP_CLASS}>{t('meetings.minutes.full', 'Transcript')}</h3>
            <div className="px-4">
              <MeetingTranscript turns={turns} startsAt={meeting.startsAt} />
            </div>
          </section>
        )}
      </div>
    </HomeCard>
  )
}
