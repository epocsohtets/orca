import type { Translate } from '@/i18n/use-translate'
import type { MailDraft } from '../../../../shared/mail/mail-types'
import { meetingPeople, personName } from './meeting-people'
import type { Meeting, MeetingMinutes } from './meeting-types'

function minutesText(meeting: Meeting, minutes: MeetingMinutes): string {
  return [
    meeting.title,
    '',
    ...minutes.summary,
    '',
    ...minutes.decisions.map((decision) => `- ${decision.text}`),
    ...minutes.topics.flatMap((topic) => [
      '',
      topic.title,
      ...topic.points.map((point) => `- ${point.text}`)
    ]),
    ''
  ].join('\n')
}

/** The minutes as a mail to everyone else who was in the meeting: the summary as its body, the minutes attached. */
export function meetingMinutesMail(
  t: Translate,
  meeting: Meeting,
  minutes: MeetingMinutes,
  viewerId: string
): MailDraft {
  const ids = [meeting.hostId, ...meeting.attendeeIds].filter(
    (id, index, all) => id !== viewerId && all.indexOf(id) === index
  )
  return {
    to: ids.map((id) => ({
      name: personName(id),
      address: meetingPeople().find((person) => person.id === id)?.email ?? null
    })),
    subject: t('mail.draft.minutesSubject', '{{title}} minutes', { title: meeting.title }),
    body: minutes.summary.join('\n'),
    attachment: {
      name: t('mail.draft.minutesFile', '{{title}} minutes.txt', { title: meeting.title }),
      text: minutesText(meeting, minutes)
    }
  }
}
