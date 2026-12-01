import type {
  MeetingBrief,
  MeetingMinutesText,
  MeetingTurnText
} from '../../shared/task-agent/work-text-types'
import { materialsBlock, type WorkTextMaterial } from './work-text-materials'
import { emptySection, gluedParticle, isText, type Checked } from './work-text-json'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function meetingContext(meeting: MeetingBrief, materials: readonly WorkTextMaterial[]): string {
  const [year, month, day] = meeting.day.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()]
  return [
    '<회의>',
    `제목: ${meeting.title}`,
    `날짜: ${meeting.day} (${weekday}요일)`,
    '참석자:',
    ...meeting.people.map(
      (person) =>
        `- id ${person.id}: ${person.name}${person.role ? `, ${person.role}` : ''}${person.id === meeting.hostId ? ' (주최)' : ''}`
    ),
    '사전 개요:',
    meeting.outline.trim() || '(없음)',
    '</회의>',
    materialsBlock('회의_자료', materials)
  ].join('\n')
}

// shortcut: no recording is transcribed on this build, so the discussion itself is written by the model; when a
// recording gives a real transcript, pass it to `meetingMinutesPrompt` and drop this call.
export function meetingDiscussionPrompt(
  meeting: MeetingBrief,
  materials: readonly WorkTextMaterial[]
): string {
  return [
    meetingContext(meeting, materials),
    '',
    '이 회의에서 실제로 오갔을 법한 논의를 대화록으로 씁니다.',
    '',
    '{"transcript": [{"speakerId": "…", "text": "…"}]}',
    '',
    '- 사전 개요의 줄을 하나씩, 그 줄이 말하는 내용으로 다룹니다. 줄이 질문이면 그 질문의 답을 찾아가고, 명사구면 그 주제의 현황과 쟁점을 말하고, 서술문이면 그 일을 어떻게 할지 말합니다. 개요가 없으면 제목이 뜻하는 일을 다룹니다.',
    '- 회의 자료에 내용이 있으면 그 안의 항목 이름과 수치를 발언에서 실제로 씁니다. 자료에 없는 수치는 말하지 않습니다.',
    '- 주제마다 논의의 모양이 달라야 합니다. 같은 말투의 문장을 주제만 바꿔 되풀이하지 않습니다. 휴가 일정을 다룰 때와 견적을 다룰 때 사람들이 하는 말은 다릅니다.',
    '- 논의 끝에 무엇을 정했는지, 누가 무엇을 언제까지 할지를 사람들이 말로 합니다. 날짜는 「목요일까지」, 「12월 4일까지」처럼 말합니다.',
    '- 각 사람은 자기 역할에 맞는 말을 합니다. 주최자가 회의를 엽니다.',
    '- 회의에서 쓰는 존댓말 입말입니다(「~하죠」, 「~할게요」, 「~인데요」). 발언은 12~20개, 한 발언은 1~3문장입니다.',
    '- speakerId 는 위 참석자의 id 그대로입니다.'
  ].join('\n')
}

const norm = (text: string): string => text.replace(/\s+/g, '')

/** Words a material holds that a discussion of it would say: its cell and line texts, without bare numbers. */
export function materialTerms(materials: readonly WorkTextMaterial[]): string[] {
  const terms = materials.flatMap((material) =>
    (material.text ?? '')
      .split(/[\t\n]/)
      .map((term) => term.trim())
      .filter((term) => term.length >= 2 && term.length <= 30 && !/^[\d\s.,:%\-/[\]]+$/.test(term))
      .filter((term) => !term.startsWith('[시트:'))
  )
  return [...new Set(terms)]
}

export function checkMeetingDiscussion(
  meeting: MeetingBrief,
  materials: readonly WorkTextMaterial[]
): (json: unknown) => Checked<{ transcript: MeetingTurnText[] }> {
  const ids = new Set(meeting.people.map((person) => person.id))
  const terms = materialTerms(materials)
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = (json as { transcript?: unknown }).transcript
    const transcript = (Array.isArray(raw) ? raw : []).flatMap((turn) =>
      isText(turn?.text) && typeof turn.speakerId === 'string'
        ? [{ speakerId: turn.speakerId, text: turn.text.trim() }]
        : []
    )
    if (transcript.length < 8 || transcript.length > 30) {
      return { problem: 'transcript 는 발언 12~20개여야 합니다' }
    }
    const stranger = transcript.find((turn) => !ids.has(turn.speakerId))
    if (stranger) {
      return { problem: `speakerId ${stranger.speakerId} 는 참석자의 id 가 아닙니다` }
    }
    if (ids.size > 1 && new Set(transcript.map((turn) => turn.speakerId)).size < 2) {
      return { problem: '한 사람만 말했습니다. 참석자들이 서로 말해야 합니다' }
    }
    const said = norm(transcript.map((turn) => turn.text).join('\n'))
    if (terms.length > 0 && terms.filter((term) => said.includes(norm(term))).length < 2) {
      return {
        problem:
          '회의 자료의 내용이 논의에 쓰이지 않았습니다. 자료의 항목 이름과 수치를 발언에서 씁니다'
      }
    }
    const glued = gluedParticle(transcript.map((turn) => turn.text).join('\n'))
    return glued
      ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
      : { value: { transcript } }
  }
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
    '{"summary": ["…", "…"], "topics": [{"title": "…", "points": [{"text": "…", "turn": 1}]}], "decisions": [{"text": "…", "turn": 1}], "followUps": [{"title": "…", "ownerId": "…", "due": "YYYY-MM-DD", "turn": 1}]}',
    '',
    '- turn 은 그 줄의 근거가 되는 발언의 번호입니다.',
    '- summary: 정확히 두 문장입니다. 첫 문장은 무엇을 다뤘는지, 둘째 문장은 가장 중요한 결론입니다. 후속 업무나 결정의 개수는 적지 않습니다.',
    '- topics: 다룬 주제마다 하나입니다. title 은 주제의 이름(짧은 명사구)이고, points 는 그 주제에서 나온 말 1~3줄입니다.',
    '- decisions: 회의에서 실제로 정한 것 가운데 가장 중요한 2~5개입니다. 하나에 한 문장이고, 함께 정한 것은 한 문장으로 묶습니다. 한 발언(turn)은 한 결정에만 씁니다.',
    '- followUps: 누군가 하기로 한 일 가운데 업무로 남길 만한 것 2~6개입니다. 한 사람이 이어서 하는 일은 하나로 묶습니다. title 은 그 사람이 업무 목록에 적을 짧은 제목입니다: 명사로 끝나고, 25자 이내이고, 마침표가 없습니다. 사전 개요의 문장을 옮겨 붙이지 않고, 할 일 자체를 씁니다(예: 「위키 대분류 6개 초안 작성」). ownerId 는 하겠다고 했거나 지목된 참석자의 id 이고, 대화록에서 맡을 사람이 정해지지 않았으면 null 입니다. due 는 발언에서 말한 날짜를 회의 날짜 기준으로 YYYY-MM-DD 로 바꾼 것이고, 날짜를 말하지 않았으면 회의 날짜의 7일 뒤입니다.'
  ].join('\n')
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
        problem: 'followUps 는 1~6개여야 합니다. 한 사람이 이어서 하는 일은 하나로 묶습니다'
      }
    }
    for (const followUp of followUps) {
      const title = isText(followUp?.title) ? followUp.title.trim() : ''
      if (!title || title.length > 32 || /[.?!]|(?:니다|세요|어요|아요)$/.test(title)) {
        return {
          problem: `followUps 의 title 「${title}」은 명사로 끝나는 25자 이내의 업무 제목이어야 합니다. 문장을 쓰지 않습니다`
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
    const glued = gluedParticle(
      [...summary, ...decisions.map((line) => line.text), ...followUps.map((f) => f.title)].join(
        '\n'
      )
    )
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
    }
    return {
      value: {
        summary: [summary[0].trim(), summary[1].trim()],
        topics: topics.map((topic) => ({
          title: topic.title,
          points: topic.points.map((point) => ({ text: point.text.trim(), turn: point.turn }))
        })),
        decisions: decisions.map((line) => ({ text: line.text.trim(), turn: line.turn })),
        followUps: followUps.map((followUp) => ({
          title: followUp.title.trim(),
          ownerId: followUp.ownerId,
          due: followUp.due,
          turn: followUp.turn
        }))
      }
    }
  }
}

export function meetingReportPrompt(title: string, minutesMarkdown: string): string {
  return [
    '<회의록>',
    minutesMarkdown,
    '</회의록>',
    '',
    `회의 「${title}」에 오지 않은 윗사람에게 올릴 결과 보고서의 초안을 씁니다. 회의록에 있는 것만 씁니다.`,
    '',
    '{"document": "…"}',
    '',
    '- 회의록을 그대로 옮기지 않습니다. 보고받는 사람이 먼저 알아야 할 것부터 씁니다: 결론, 정한 것과 그 까닭, 누가 무엇을 언제까지 하는지, 보고받는 사람이 정해 주어야 할 것(있을 때만).',
    '- 사람 이름, 날짜, 수치는 회의록에 적힌 그대로 씁니다.',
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
  return glued
    ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
    : { value: { document: `${document.trim()}\n` } }
}
