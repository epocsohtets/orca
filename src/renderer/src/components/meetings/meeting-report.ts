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

// shortcut: the meeting agent's report is built from the minutes by this script, in Korean as the minutes are;
// a real agent writes it from the transcript.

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

/**
 * The report draft: what was decided, what was said for each topic, and who does what by when. As `minutes` it
 * is the meeting's record itself, with nothing left to check before a report.
 */
export function meetingReportMarkdown(
  meeting: Meeting,
  tasks: readonly MeetingTask[],
  kind: 'report' | 'minutes' = 'report'
): string {
  const minutes = meeting.minutes
  const start = new Date(meeting.startsAt)
  const people = [meeting.hostId, ...meeting.attendeeIds].map(personName)
  const ownerOf = (followUp: Meeting['followUps'][number]): string => {
    const task = tasks.find((entry) => entry.id === followUp.taskId)
    const owner = task?.assigneeId ?? followUp.suggestedOwnerId
    return owner ? personName(owner) : '담당 미정'
  }
  return [
    kind === 'minutes' ? `# ${meeting.title} 회의록` : `# ${meeting.title} 결과 보고 (초안)`,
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
    '',
    ...(kind === 'minutes'
      ? []
      : [
          '## 보고 전에 확인할 것',
          '',
          '- 결정 사항에 빠진 것이 없는지 참석자에게 확인',
          '- 담당이 정해지지 않은 후속 업무의 담당과 기한',
          ''
        ])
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
 * Writes the report draft into the meeting's folder and opens it there.
 * Returns the file's path; null without a work folder location.
 */
export async function writeMeetingReport(
  meeting: Meeting,
  tasks: readonly MeetingTask[]
): Promise<string | null> {
  const folder = await meetingFolder(meeting)
  if (!folder) {
    return null
  }
  const filePath = inFolder(folder, MEETING_REPORT_FILE)
  await window.api.fs.writeFile({ filePath, content: meetingReportMarkdown(meeting, tasks) })
  openFolderWorkspaceFile(filePath)
  return filePath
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
          const content = meetingReportMarkdown(meeting, useMeetings.getState().tasks, 'minutes')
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
