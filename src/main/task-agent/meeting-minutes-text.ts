import type {
  MeetingBrief,
  MeetingMinutesText,
  MeetingTurnText
} from '../../shared/task-agent/work-text-types'
import { materialsBlock, type WorkTextMaterial } from './work-text-materials'
import { commentsBlock } from './task-agent-text'
import { emptySection, gluedParticle, isText, type Checked } from './work-text-json'
import {
  calendarLines,
  tableFacts,
  withCalendarWeekdays,
  withKoreanDates
} from './work-text-figures'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const personName = (meeting: MeetingBrief, id: string): string =>
  meeting.people.find((person) => person.id === id)?.name ?? id

export function meetingContext(
  meeting: MeetingBrief,
  materials: readonly WorkTextMaterial[]
): string {
  const [year, month, day] = meeting.day.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()]
  return [
    '<회의>',
    `제목: ${meeting.title}`,
    `날짜: ${meeting.day} (${weekday}요일)${meeting.time ? `, ${meeting.time}에 시작` : ''}`,
    '참석자:',
    ...meeting.people.map(
      (person) =>
        `- id ${person.id}: ${person.name}${person.role ? `, ${person.role}` : ''}${person.id === meeting.hostId ? ' (주최)' : ''}`
    ),
    '사전 개요:',
    meeting.outline.trim() || '(없음)',
    ...(meeting.task
      ? [
          `이 회의가 나온 업무: ${meeting.task.title}${meeting.task.orgTask ? ` (조직과제: ${meeting.task.orgTask})` : ''}`,
          '그 업무의 본문:',
          meeting.task.body.trim() || '(본문 없음)',
          ...commentsBlock(meeting.task.comments),
          ...(meeting.task.document
            ? [
                `<그_업무의_결과_문서 이름="${meeting.task.document.name}">`,
                '그 업무에서 지금까지 나온 결과입니다. 회의는 이 문서가 정한 것에서 출발합니다: 이 문서와 다르게 정할 때는 무엇을 왜 바꾸는지를 사람들이 말로 합니다. 모르는 채로 어긋나게 정하지 않습니다.',
                meeting.task.document.text,
                '</그_업무의_결과_문서>'
              ]
            : [])
        ]
      : []),
    '</회의>',
    // Dates are read from here, never counted: a weekday counted wrong was the commonest slip.
    `<달력>\n${calendarLines(meeting.day)}\n</달력>`,
    ...(meeting.mine
      ? [
          `<${personName(meeting, meeting.mine.personId)}의_업무_목록>`,
          ...(meeting.mine.tasks.length > 0
            ? meeting.mine.tasks.map(
                (task) =>
                  `- id ${task.id}: ${task.title} (${task.status}${task.due ? `, 마감 ${task.due}` : ''}${task.orgTask ? `, 조직과제 ${task.orgTask}` : ''})`
              )
            : ['(열린 업무 없음)']),
          ...(meeting.mine.done?.length
            ? [
                '지난 14일에 끝낸 업무:',
                ...meeting.mine.done.map((task) => `- ${task.title} (${task.doneOn}에 완료)`)
              ]
            : []),
          `</${personName(meeting, meeting.mine.personId)}의_업무_목록>`
        ]
      : []),
    materialsBlock('회의_자료', materials),
    ...(tableFacts(materials).lines.length > 0
      ? [
          '<자료에서_센_값>',
          '앱이 표에서 직접 센 값입니다. 합계와 개수는 이 값을 씁니다.',
          ...tableFacts(materials).lines,
          '</자료에서_센_값>'
        ]
      : [])
  ].join('\n')
}

/** Minutes from a transcript: the same call whether the transcript was recorded or written. */
export function meetingMinutesPrompt(
  meeting: MeetingBrief,
  materials: readonly WorkTextMaterial[],
  transcript: readonly MeetingTurnText[]
): string {
  const name = (id: string): string => meeting.people.find((person) => person.id === id)?.name ?? id
  return [
    meetingContext(meeting, materials),
    '<대화록>',
    ...transcript.map((turn, index) => `${index + 1}. ${name(turn.speakerId)}: ${turn.text}`),
    '</대화록>',
    '',
    '이 대화록으로 회의록을 씁니다. 대화록에서 말한 것만 씁니다.',
    '',
    '{"summary": ["…", "…"], "topics": [{"title": "…", "points": [{"text": "…", "turn": 1}]}], "decisions": [{"text": "…", "turn": 1}], "followUps": [{"title": "…", "ownerId": "…", "due": "YYYY-MM-DD", "turn": 1, "taskId": null}]}',
    '',
    '- turn 은 그 줄의 근거가 되는 발언의 번호입니다.',
    '- 업무의 상태를 말할 때는 이 다섯 낱말만 씁니다: 백로그, 할 일, 진행 중, 완료, 보류.',
    '- summary, topics, decisions 의 문장에서 날짜는 「12월 3일」처럼 씁니다. 요일이 도움이 되면 「12월 3일(목)」로 씁니다. YYYY-MM-DD 꼴은 followUps 의 due 에만 씁니다.',
    '- 대화록에서 「모른다」, 「확인해야 한다」고 한 것은 회의록에도 그렇게 남깁니다: 주제의 points 에 「확인 필요:」로 시작하는 온전한 한 문장으로 적습니다. 그 문장은 누가 무엇을 확인하는지를 말하고 「합니다.」로 끝납니다(예: 「확인 필요: 이서준 님이 이름이 어긋난 항목이 몇 건인지 셉니다.」). 「…인지, 이서준」처럼 이름만 붙인 토막으로 쓰지 않습니다. 그리고 확인하기로 한 사람이 있으면 followUps 에 그 사람의 업무로 넣습니다. 대화록에 없는 수치나 사실로 채우지 않습니다.',
    '- summary: 정확히 두 문장입니다. 첫 문장은 무엇을 다뤘는지, 둘째 문장은 가장 중요한 결론입니다. 후속 업무나 결정의 개수는 적지 않습니다.',
    '- topics: 다룬 주제마다 하나입니다. title 은 주제의 이름(짧은 명사구)이고, points 는 그 주제에서 나온 말 1~3줄입니다.',
    '- decisions: 회의에서 실제로 정한 것 가운데 가장 중요한 2~5개입니다. 하나에 한 문장이고, 함께 정한 것은 한 문장으로 묶습니다. 한 발언(turn)은 한 결정에만 씁니다.',
    '- followUps: 누군가 하기로 한 일 가운데 업무로 남길 만한 것 2~6개입니다. 한 사람이 이어서 하는 일은 하나로 묶습니다. title 은 그 사람이 업무 목록에 적을 짧은 제목입니다: 명사로 끝나고, 25자 이내이고, 마침표가 없습니다. 사전 개요의 문장을 옮겨 붙이지 않고, 할 일 자체를 씁니다(예: 「위키 대분류 6개 초안 작성」). ownerId 는 하겠다고 했거나 지목된 참석자의 id 이고, 대화록에서 맡을 사람이 정해지지 않았으면 null 입니다. due 는 발언에서 말한 날짜를 회의 날짜 기준으로 YYYY-MM-DD 로 바꾼 것이고, 날짜를 말하지 않았으면 회의 날짜의 7일 뒤입니다.',
    ...(meeting.mine
      ? [
          `- followUps 의 taskId: 그 일이 ${personName(meeting, meeting.mine.personId)}의 업무 목록에 이미 있는 업무이면 그 업무의 id 이고 title 은 그 업무의 제목 그대로입니다. 목록에 없는 새 일이면 null 입니다. 회의록의 어떤 문장도 그 업무 목록과 어긋나면 안 됩니다.`
        ]
      : [])
  ].join('\n')
}

const norm = (text: string): string => text.replace(/\s+/g, '')

/**
 * The open task of mine a follow-up already is: the one the writer named, or one with the follow-up's own title.
 * Only a follow-up that is mine can be one of my tasks.
 */
export function existingTask(
  meeting: MeetingBrief,
  ownerId: string | null,
  title: string,
  taskId: unknown
): { id: string; title: string; dueDate?: string | null } | null {
  if (!meeting.mine || ownerId !== meeting.mine.personId) {
    return null
  }
  return (
    meeting.mine.tasks.find((task) => task.id === taskId) ??
    meeting.mine.tasks.find((task) => norm(task.title) === norm(title)) ??
    null
  )
}

export function checkMeetingMinutes(
  meeting: MeetingBrief,
  turnCount: number
): (json: unknown) => Checked<MeetingMinutesText> {
  const ids = new Set(meeting.people.map((person) => person.id))
  const turn = (value: unknown): value is number =>
    Number.isInteger(value) && Number(value) >= 1 && Number(value) <= turnCount
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = json as Partial<MeetingMinutesText>
    const summary = Array.isArray(raw.summary) ? raw.summary.filter(isText) : []
    if (summary.length !== 2) {
      return { problem: 'summary 는 정확히 두 문장이어야 합니다' }
    }
    const topics = (Array.isArray(raw.topics) ? raw.topics : []).map((topic) => ({
      title: isText(topic?.title) ? topic.title.trim() : '',
      points: (Array.isArray(topic?.points) ? topic.points : []).filter(
        (point) => isText(point?.text) && turn(point.turn)
      )
    }))
    if (topics.length === 0 || topics.some((topic) => !topic.title || topic.points.length === 0)) {
      return {
        problem: 'topics 의 주제마다 title 과, 발언 번호(turn)가 맞는 points 가 있어야 합니다'
      }
    }
    if (new Set(topics.map((topic) => topic.title)).size !== topics.length) {
      return { problem: 'topics 의 title 이 서로 달라야 합니다' }
    }
    const decisions = (Array.isArray(raw.decisions) ? raw.decisions : []).filter(
      (line) => isText(line?.text) && turn(line.turn)
    )
    if (decisions.length === 0) {
      return { problem: 'decisions 에 발언 번호(turn)가 맞는 결정이 하나 이상 있어야 합니다' }
    }
    if (new Set(decisions.map((line) => line.turn)).size !== decisions.length) {
      return { problem: 'decisions 의 turn 이 겹칩니다. 한 발언은 한 결정에만 씁니다' }
    }
    const followUps = Array.isArray(raw.followUps) ? raw.followUps : []
    if (followUps.length === 0 || followUps.length > 6) {
      return {
        problem: 'followUps 는 1~6개여야 합니다. 한 사람이 이어서 하는 일은 하나로 묶습니다',
        quote: `후속 업무 ${followUps.length}개`
      }
    }
    for (const followUp of followUps) {
      const title = isText(followUp?.title) ? followUp.title.trim() : ''
      if (!title || title.length > 32 || /[.?!]|(?:니다|세요|어요|아요)$/.test(title)) {
        return {
          problem: `followUps 의 title 「${title}」은 명사로 끝나는 25자 이내의 업무 제목이어야 합니다. 문장을 쓰지 않습니다`,
          quote: title
        }
      }
      if (followUp.ownerId !== null && !ids.has(followUp.ownerId)) {
        return {
          problem: `followUps 의 ownerId ${String(followUp.ownerId)} 는 참석자의 id 나 null 이어야 합니다`
        }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(followUp.due ?? '') || followUp.due < meeting.day) {
        return {
          problem: `followUps 의 due ${String(followUp.due)} 는 회의 날짜 ${meeting.day} 이후의 YYYY-MM-DD 여야 합니다`
        }
      }
      if (!turn(followUp.turn)) {
        return { problem: 'followUps 의 turn 이 대화록의 발언 번호가 아닙니다' }
      }
    }
    // 「후속 업무 4건」 beside three tasks: the lists below are the count, so the summary states none.
    if (/(?:후속|결정|할 일)[^.]{0,12}?\d+\s*(?:건|개|가지)/.test(summary.join(' '))) {
      return { problem: 'summary 에 후속 업무나 결정의 개수를 적지 않습니다' }
    }
    // Dates are put right here, not asked for again: the ISO form becomes 12월 3일, and a weekday the calendar
    // does not give the date becomes the calendar's.
    const said = (text: string): string =>
      withCalendarWeekdays(withKoreanDates(text.trim()), meeting.day)
    // 「…인지, 이서준」: a line to be confirmed is a whole sentence that says who confirms what.
    const fragment = topics
      .flatMap((topic) => topic.points.map((point) => point.text.trim()))
      .find((text) => text.startsWith('확인 필요') && !/(?:니다|세요)\.?$/.test(text))
    const glued = gluedParticle(
      [...summary, ...decisions.map((line) => line.text), ...followUps.map((f) => f.title)].join(
        '\n'
      )
    )
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    }
    const value: MeetingMinutesText = {
      summary: [said(summary[0]), said(summary[1])],
      topics: topics.map((topic) => ({
        title: topic.title,
        points: topic.points.map((point) => ({ text: said(point.text), turn: point.turn }))
      })),
      decisions: decisions.map((line) => ({ text: said(line.text), turn: line.turn })),
      followUps: followUps.map((followUp) => {
        const known = existingTask(meeting, followUp.ownerId, followUp.title, followUp.taskId)
        return {
          title: known?.title ?? followUp.title.trim(),
          ownerId: followUp.ownerId,
          // A follow-up that is a task I have keeps that task's own date.
          due: known?.dueDate ?? followUp.due,
          turn: followUp.turn,
          taskId: known?.id ?? null
        }
      })
    }
    // Asked for again as a sentence; a fragment that stays is kept rather than losing the minutes over it.
    return fragment
      ? {
          problem: `「${fragment}」는 토막입니다. 「확인 필요:」 줄은 누가 무엇을 확인하는지를 말하는 온전한 한 문장으로 쓰고 「합니다.」로 끝냅니다`,
          quote: fragment,
          rescued: value
        }
      : { value }
  }
}

export function meetingReportPrompt(
  title: string,
  minutesMarkdown: string,
  taskFiles: readonly { task: string; files: string[] }[] = []
): string {
  return [
    '<회의록>',
    minutesMarkdown,
    '</회의록>',
    ...(taskFiles.length > 0
      ? [
          '<업무_폴더의_파일>',
          '회의가 다룬 업무의 폴더에 지금 있는 파일입니다. 어떤 것이 「아직 정해지지 않았다」, 「자료가 없다」고 쓰기 전에 여기를 봅니다: 그 내용의 파일이 있으면 정해지지 않았다고 쓰지 않고, 그 파일에 있다고 씁니다.',
          ...taskFiles.map(
            (entry) => `- ${entry.task}: ${entry.files.join(', ') || '(파일 없음)'}`
          ),
          '</업무_폴더의_파일>'
        ]
      : []),
    '',
    `회의 「${title}」에 오지 않은 윗사람에게 올릴 결과 보고서의 초안을 씁니다. 회의록에 있는 것만 씁니다.`,
    '',
    '{"document": "…"}',
    '',
    '- 까닭은 회의록에 까닭이 있을 때만 씁니다. 「회의에서 그렇게 정했습니다」는 까닭이 아닙니다: 까닭이 없으면 그 칸이나 문장을 두지 않습니다.',
    '- 회의록을 그대로 옮기지 않습니다. 보고받는 사람이 먼저 알아야 할 것부터 씁니다: 결론, 정한 것과 그 까닭, 누가 무엇을 언제까지 하는지, 보고받는 사람이 정해 주어야 할 것(있을 때만).',
    '- 사람 이름과 수치는 회의록에 적힌 그대로 씁니다. 날짜는 글과 표 어디서나 「12월 3일」처럼 씁니다. 업무의 상태는 회의록의 낱말(백로그, 할 일, 진행 중, 완료, 보류) 그대로 씁니다.',
    '- 확인할 것을 적을 때는 누가 무엇을 확인하는지를 말하는 온전한 문장으로 쓰거나, 「확인할 것 | 확인하는 사람」 두 칸의 표로 씁니다.',
    '- 내용이 없는 절을 만들지 않습니다.',
    `- markdown 으로 쓰고 첫 줄은 「# ${title} 결과 보고 (초안)」입니다.`
  ].join('\n')
}

export function checkMeetingReport(json: unknown): Checked<{ document: string }> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
  const document = (json as { document?: unknown }).document
  if (!isText(document) || !document.trim().startsWith('# ') || document.length < 150) {
    return { problem: 'document 는 「# 제목」으로 시작하는 실제 내용이어야 합니다' }
  }
  const empty = emptySection(document)
  if (empty) {
    return { problem: `「${empty}」 절에 내용이 없습니다` }
  }
  const glued = gluedParticle(document)
  // A report is read by a person, tables too: every date is written 12월 3일, here rather than asked for again.
  return glued
    ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    : { value: { document: `${withKoreanDates(document.trim())}\n` } }
}
