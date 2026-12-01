import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  ensureSampleFolderWorkspace,
  openFolderWorkspaceFile
} from '@/components/work/work-task-workspace'
import { personName } from './meeting-people'
import { isScheduledMeeting, useMeetings } from './meetings-store'
import type { Meeting, MeetingTask } from './meeting-types'

import type { WorkTextFailure } from '../../../../shared/task-agent/work-text-types'

export const MEETING_REPORT_FILE = '보고서 초안.md'
export const MEETING_MINUTES_FILE = '회의록.md'
export const MEETING_FOLDER = 'orca-meetings'

/** Whether a line asked of the meeting agent asks for a document. */
export const asksForReport = (question: string): boolean => /보고|문서|초안/.test(question)

const clock = (at: number): string =>
  new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })

function dueLabel(key: string): string {
  const [, month, day] = key.split('-').map(Number)
  return `${month}월 ${day}일`
}

/** The meeting's record as a document: what was decided, what was said for each topic, who does what by when. */
export function meetingMinutesMarkdown(meeting: Meeting, tasks: readonly MeetingTask[]): string {
  const minutes = meeting.minutes
  const start = new Date(meeting.startsAt)
  const people = [meeting.hostId, ...meeting.attendeeIds].map(personName)
  const ownerOf = (followUp: Meeting['followUps'][number]): string => {
    const task = tasks.find((entry) => entry.id === followUp.taskId)
    const owner = task?.assigneeId ?? followUp.suggestedOwnerId
    return owner ? personName(owner) : '담당 미정'
  }
  return [
    `# ${meeting.title} 회의록`,
    '',
    `- 일시: ${start.getMonth() + 1}월 ${start.getDate()}일 ${clock(meeting.startsAt)}–${clock(meeting.endsAt)}`,
    `- 참석: ${people.join(', ')}`,
    ...(meeting.place ? [`- 장소: ${meeting.place}`] : []),
    '',
    '## 요약',
    '',
    ...(minutes?.summary ?? []),
    '',
    '## 결정 사항',
    '',
    ...(minutes?.decisions ?? []).map((line, index) => `${index + 1}. ${line.text}`),
    '',
    ...(minutes?.topics ?? []).flatMap((topic) => [
      `## ${topic.title}`,
      '',
      ...topic.points.map((point) => `- ${point.text}`),
      ''
    ]),
    '## 후속 업무',
    '',
    ...meeting.followUps.map(
      (followUp) => `- ${followUp.text}: ${ownerOf(followUp)}, ${dueLabel(followUp.due)}까지`
    ),
    ''
  ].join('\n')
}

/** The meeting's own folder (a folder workspace of its own, a row of the sidebar's 회의 group); null without a work folder location. */
async function meetingFolder(meeting: Meeting): Promise<string | null> {
  const workspaceId = await ensureSampleFolderWorkspace({
    sampleFolder: MEETING_FOLDER,
    name: meeting.title,
    title: meeting.title,
    groupName: translate('meetings.title', 'Meetings')
  })
  return (
    selectFolderWorkspaces(useAppStore.getState()).find((entry) => entry.id === workspaceId)
      ?.folderPath ?? null
  )
}

const inFolder = (folder: string, name: string): string =>
  `${folder}${folder.includes('\\') ? '\\' : '/'}${name}`

/**
 * Has the model write the report draft from the meeting's minutes, saves it into the meeting's folder and opens
 * it there. `path` is null without a work folder location.
 */
export async function writeMeetingReport(
  meeting: Meeting,
  tasks: readonly MeetingTask[],
  onText?: (raw: string) => void
): Promise<{ ok: true; path: string | null } | { ok: false; error: WorkTextFailure }> {
  const folder = await meetingFolder(meeting)
  if (!folder) {
    return { ok: true, path: null }
  }
  const written = await window.api.workText.write(
    {
      kind: 'meetingReport',
      title: meeting.title,
      minutesMarkdown: meetingMinutesMarkdown(meeting, tasks)
    },
    onText
  )
  if (!written.ok) {
    return written
  }
  const filePath = inFolder(folder, MEETING_REPORT_FILE)
  await window.api.fs.writeFile({ filePath, content: written.value.document })
  openFolderWorkspaceFile(filePath)
  return { ok: true, path: filePath }
}

const rowed = new Set<string>()
let rowing: Promise<void> = Promise.resolve()

/**
 * Every meeting made here that has minutes gets its folder, with the minutes in it as 회의록.md, so the sidebar's
 * 회의 group lists it from the moment it ends; a file already there is never written over.
 */
function giveEndedMeetingsTheirFolders(): void {
  const app = useAppStore.getState()
  if (!app.settings?.workspaceDir || !app.workspaceSessionReady) {
    return
  }
  const ended = useMeetings
    .getState()
    .meetings.filter((m) => m.minutes && isScheduledMeeting(m.id) && !rowed.has(m.id))
    .sort((a, b) => a.endsAt - b.endsAt)
  for (const { id } of ended) {
    rowed.add(id)
    // One after the other: two folders made at once would each make the 회의 group.
    rowing = rowing
      .then(async () => {
        const meeting = useMeetings.getState().meetings.find((m) => m.id === id)
        const folder = meeting && (await meetingFolder(meeting))
        if (!meeting || !folder) {
          return
        }
        const filePath = inFolder(folder, MEETING_MINUTES_FILE)
        const written = await window.api.fs.stat({ filePath }).then(
          () => true,
          () => false
        )
        if (!written) {
          const content = meetingMinutesMarkdown(meeting, useMeetings.getState().tasks)
          await window.api.fs.writeFile({ filePath, content })
        }
      })
      .catch(() => {
        rowed.delete(id)
      })
  }
}

if (typeof window !== 'undefined' && window.api?.fs) {
  useMeetings.subscribe(giveEndedMeetingsTheirFolders)
  // The meetings are read from storage before the work folder location is known: once more when it is.
  const stop = useAppStore.subscribe((app) => {
    if (app.settings?.workspaceDir && app.workspaceSessionReady) {
      stop()
      giveEndedMeetingsTheirFolders()
    }
  })
  giveEndedMeetingsTheirFolders()
}
