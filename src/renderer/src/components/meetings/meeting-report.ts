import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { activateAndRevealFolderWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { ensureSampleFolderWorkspace } from '@/components/work/work-task-workspace'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { personName } from './meeting-people'
import type { Meeting, MeetingTask } from './meeting-types'

// shortcut: the meeting agent's report is built from the minutes by this script, in Korean as the minutes are;
// a real agent writes it from the transcript.

export const MEETING_REPORT_FILE = '보고서 초안.md'
const MEETING_FOLDER = 'orca-meetings'

/** Whether a line asked of the meeting agent asks for a document. */
export const asksForReport = (question: string): boolean => /보고|문서|초안/.test(question)

const clock = (at: number): string =>
  new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })

function dueLabel(key: string): string {
  const [, month, day] = key.split('-').map(Number)
  return `${month}월 ${day}일`
}

/** The report draft: what was decided, what was said for each topic, and who does what by when. */
export function meetingReportMarkdown(meeting: Meeting, tasks: readonly MeetingTask[]): string {
  const minutes = meeting.minutes
  const start = new Date(meeting.startsAt)
  const people = [meeting.hostId, ...meeting.attendeeIds].map(personName)
  const ownerOf = (followUp: Meeting['followUps'][number]): string => {
    const task = tasks.find((entry) => entry.id === followUp.taskId)
    const owner = task?.assigneeId ?? followUp.suggestedOwnerId
    return owner ? personName(owner) : '담당 미정'
  }
  return [
    `# ${meeting.title} 결과 보고 (초안)`,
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
    '## 보고 전에 확인할 것',
    '',
    '- 결정 사항에 빠진 것이 없는지 참석자에게 확인',
    '- 담당이 정해지지 않은 후속 업무의 담당과 기한',
    ''
  ].join('\n')
}

/**
 * Writes the report draft into the meeting's own folder (a folder workspace of its own) and opens it there.
 * Returns the file's path; null without a work folder location.
 */
export async function writeMeetingReport(
  meeting: Meeting,
  tasks: readonly MeetingTask[]
): Promise<string | null> {
  const workspaceId = await ensureSampleFolderWorkspace({
    sampleFolder: MEETING_FOLDER,
    name: meeting.title,
    title: meeting.title,
    groupName: translate('meetings.title', 'Meetings')
  })
  const folder = selectFolderWorkspaces(useAppStore.getState()).find(
    (entry) => entry.id === workspaceId
  )?.folderPath
  if (!workspaceId || !folder) {
    return null
  }
  const filePath = `${folder}${folder.includes('\\') ? '\\' : '/'}${MEETING_REPORT_FILE}`
  await window.api.fs.writeFile({ filePath, content: meetingReportMarkdown(meeting, tasks) })
  const outcome = activateAndRevealFolderWorkspaceWithOutcome(workspaceId, {
    providesInitialSurface: true
  })
  if (!('refused' in outcome)) {
    useAppStore.getState().openFile({
      filePath,
      relativePath: MEETING_REPORT_FILE,
      worktreeId: folderWorkspaceKey(workspaceId),
      runtimeEnvironmentId: null,
      language: detectLanguage(filePath),
      mode: 'edit'
    })
  }
  return filePath
}
