import type {
  WorkTextRequest,
  WorkTextResult,
  WorkTextValue
} from '../../shared/task-agent/work-text-types'
import type { ClaudeTextRun } from './claude-text-run'
import { checkMeetingMinutes, meetingMinutesPrompt } from './meeting-minutes-text'
import { checkTaskDocument, taskDocumentPrompt, taskRevisionPrompt } from './task-agent-text'
import { checkTaskPlan, taskPlanPrompt } from './task-plan-text'
import { checkMeetingDiscussion, meetingDiscussionPrompt } from './meeting-discussion-text'
import { checkSettlementNote, settlementNotePrompt } from './settlement-note-text'
import { checkMeetingReport, meetingReportPrompt } from './meeting-report-text'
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
        check: checkTaskDocument(request.fileName, { brief: request.brief, materials }),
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
        check: checkTaskDocument(request.fileName, {
          brief: request.brief,
          materials,
          before: request.document
        }),
        onText
      })
    }
    case 'settlementNote': {
      const folder = await readFolderMaterials(request.folder ?? null)
      const mails = folder.filter(
        (material) => /\.(?:eml|msg)$/i.test(material.name) && material.text !== null
      )
      const sources = folder.filter(
        (material) =>
          material.text !== null &&
          [request.summary.sourceName, request.summary.check?.sourceName].includes(material.name)
      )
      return runCheckedJson(run, {
        prompt: settlementNotePrompt(
          request.title,
          request.summary,
          mails,
          request.comments,
          sources
        ),
        check: checkSettlementNote(request.summary, mails, request.comments, sources),
        onText
      })
    }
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
        prompt: meetingReportPrompt(request.title, request.minutesMarkdown, request.taskFiles),
        check: checkMeetingReport,
        onText
      })
  }
}
