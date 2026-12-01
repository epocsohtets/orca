import type {
  WorkTextRequest,
  WorkTextResult,
  WorkTextValue
} from '../../shared/task-agent/work-text-types'
import type { ClaudeTextRun } from './claude-text-run'
import {
  checkMeetingDiscussion,
  checkMeetingMinutes,
  checkMeetingReport,
  meetingDiscussionPrompt,
  meetingMinutesPrompt,
  meetingReportPrompt
} from './meeting-minutes-text'
import {
  checkSettlementNote,
  checkTaskDocument,
  checkTaskPlan,
  settlementNotePrompt,
  taskDocumentPrompt,
  taskPlanPrompt,
  taskRevisionPrompt
} from './task-agent-text'
import { runCheckedJson } from './work-text-json'
import {
  readFolderMaterials,
  readWorkTextMaterial,
  type WorkTextMaterial
} from './work-text-materials'

type AnyResult = WorkTextResult<WorkTextValue[WorkTextRequest['kind']]>

const meetingMaterials = (
  materials: readonly { name: string; path?: string }[]
): Promise<WorkTextMaterial[]> =>
  Promise.all(
    materials.map(async (material) =>
      material.path ? readWorkTextMaterial(material.path) : { name: material.name, text: null }
    )
  )

/**
 * Writes one text of a task's agent or a meeting's agent. The files are read here and given to the model as
 * text; the model has no tools, and whatever it returns the caller writes to disk itself.
 */
export async function writeWorkText(
  run: ClaudeTextRun,
  request: WorkTextRequest,
  onText?: (soFar: string) => void
): Promise<AnyResult> {
  switch (request.kind) {
    case 'taskPlan': {
      const materials = await readFolderMaterials(request.brief.folder)
      return runCheckedJson(run, {
        prompt: taskPlanPrompt(request.brief, materials, request.fileName),
        check: checkTaskPlan(request.brief),
        onText
      })
    }
    case 'taskDocument': {
      const materials = await readFolderMaterials(request.brief.folder, [request.fileName])
      return runCheckedJson(run, {
        prompt: taskDocumentPrompt(
          request.brief,
          materials,
          request.plan,
          request.answer,
          request.fileName
        ),
        check: checkTaskDocument(request.fileName),
        onText
      })
    }
    case 'taskRevision': {
      const materials = await readFolderMaterials(request.brief.folder, [request.fileName])
      return runCheckedJson(run, {
        prompt: taskRevisionPrompt(
          request.brief,
          materials,
          request.fileName,
          request.document,
          request.line
        ),
        check: checkTaskDocument(request.fileName, request.document),
        onText
      })
    }
    case 'settlementNote':
      return runCheckedJson(run, {
        prompt: settlementNotePrompt(request.title, request.summary),
        check: checkSettlementNote(request.summary),
        onText
      })
    case 'meetingDiscussion': {
      const materials = await meetingMaterials(request.meeting.materials)
      return runCheckedJson(run, {
        prompt: meetingDiscussionPrompt(request.meeting, materials),
        check: checkMeetingDiscussion(request.meeting, materials),
        onText
      })
    }
    case 'meetingMinutes': {
      const materials = await meetingMaterials(request.meeting.materials)
      return runCheckedJson(run, {
        prompt: meetingMinutesPrompt(request.meeting, materials, request.transcript),
        check: checkMeetingMinutes(request.meeting, request.transcript.length),
        onText
      })
    }
    case 'meetingReport':
      return runCheckedJson(run, {
        prompt: meetingReportPrompt(request.title, request.minutesMarkdown),
        check: checkMeetingReport,
        onText
      })
  }
}
