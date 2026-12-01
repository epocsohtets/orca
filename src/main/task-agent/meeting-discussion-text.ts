import type { MeetingBrief, MeetingTurnText } from '../../shared/task-agent/work-text-types'
import { meetingContext, personName } from './meeting-minutes-text'
import type { WorkTextMaterial } from './work-text-materials'
import { gluedParticle, isText, type Checked } from './work-text-json'
import {
  figureCheck,
  inventedFigures,
  tableFacts,
  withCalendarWeekdays,
  withoutSentences
} from './work-text-figures'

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
    '- 회의 자료에 내용이 있으면 그 안의 항목 이름과 수치를 발언에서 실제로 씁니다. 표의 합계나 개수를 말할 때는 「자료에서 센 값」에 적힌 값을 씁니다.',
    '- 날짜의 요일은 위 달력에서 읽습니다. 세어서 맞추지 않습니다. 회의가 시작한 시각보다 앞선 때(오후 회의에서 「오늘 오전」)에 할 일을 잡지 않습니다.',
    '- 아는 것은 위에 적힌 것뿐입니다: 제목, 참석자와 그 역할, 사전 개요의 낱말, 회의가 나온 업무와 그 본문, 자료. 이것들에서 논의를 구체적으로 끌어냅니다. 개요의 줄에 든 낱말(무엇을, 누구의, 언제의)을 그대로 받아, 그 일을 맡은 역할의 사람이 자기 일로 말합니다. 업무 본문의 체크리스트와 완료 기준이 있으면 그 항목을 두고 말합니다.',
    '- 위에 없는 사실은 지어내지 않습니다: 건수, 금액, 비율 같은 수치, 참석자가 아닌 사람의 이름, 이미 일어난 일의 날짜, 제품이나 거래처의 이름. 그런 사실이 필요한 대목에서는 사람들이 「그 수치는 지금 없다」고 말하고, 누가 언제까지 확인할지를 정합니다. 앞으로 할 일의 기한은 말해도 됩니다.',
    '- 주제마다 논의의 모양이 달라야 합니다. 같은 말투의 문장을 주제만 바꿔 되풀이하지 않습니다. 휴가 일정을 다룰 때와 견적을 다룰 때 사람들이 하는 말은 다릅니다.',
    ...(meeting.mine
      ? [
          `- ${personName(meeting, meeting.mine.personId)}의 업무 목록은 지금 inAX 에 있는 실제 업무입니다. 이 목록과 어긋나는 말을 하지 않습니다: 목록에 있는 업무를 모른다고 하거나, 「진행 중」인 일을 시작도 안 했다고 하지 않습니다. 논의가 그 업무에 닿으면 그 업무의 제목으로 부르고, 이미 있는 업무를 새로 맡는 것처럼 말하지 않습니다.`
        ]
      : []),
    '- 업무 목록의 사실은 업무마다 따로입니다. 한 업무의 마감, 시각, 파일을 다른 업무에 붙이지 않고, 두 업무의 마감을 한 문장으로 합쳐 말하지 않습니다(시각은 그 업무에 시각이 적혀 있을 때만 말합니다).',
    '- 업무를 어떻게 하는지(무슨 자료와 대조하는지, 어떤 파일로 하는지)는 그 업무의 결과 문서나 파일 이름에 있는 대로만 말합니다. 거기에 없으면 방법을 지어내지 않고 무엇을 언제까지 하는지만 말합니다.',
    '- 논의 끝에 무엇을 정했는지, 누가 무엇을 언제까지 할지를 사람들이 말로 합니다. 날짜는 「목요일까지」, 「12월 4일까지」처럼 말합니다.',
    '- 각 사람은 자기 역할에 맞는 말을 합니다. 주최자가 회의를 엽니다.',
    '- 사람이 회의에서 하는 말로 씁니다: 「및」 같은 문서 투 낱말을 쓰지 않고, 업무의 상태나 마감을 화면에서 읽듯 늘어놓지 않습니다. 모른다는 말도 사람이 하듯 합니다(「그 숫자는 제가 지금 안 들고 왔어요」). 업무 목록의 업무는 사전 개요의 줄이 그 일에 닿을 때만 꺼냅니다.',
    '- 회의에서 쓰는 존댓말 입말입니다(「~하죠」, 「~할게요」, 「~인데요」). 발언은 12~20개, 한 발언은 1~3문장입니다.',
    '- speakerId 는 위 참석자의 id 그대로입니다.'
  ].join('\n')
}

const norm = (text: string): string => text.replace(/\s+/g, '')

/** Everything the model was given about the meeting, as one text. */
function meetingGiven(meeting: MeetingBrief, materials: readonly WorkTextMaterial[]): string {
  return [
    meeting.title,
    meeting.outline,
    meeting.task?.title ?? '',
    meeting.task?.body ?? '',
    meeting.task?.document?.text ?? '',
    ...(meeting.task?.comments ?? []).map((comment) => comment.text),
    // The titles of my tasks and their 조직과제 are inputs too: a number in one of them may be said.
    ...(meeting.mine?.tasks ?? []).map(
      (task) => `${task.title} ${task.orgTask ?? ''} ${task.due ?? ''}`
    ),
    ...(meeting.mine?.done ?? []).map((task) => task.title),
    ...meeting.people.map((person) => `${person.name} ${person.role}`),
    ...materials.map((material) => `${material.name}\n${material.text ?? ''}`)
  ].join('\n')
}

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
  const allowed = figureCheck(meetingGiven(meeting, materials), tableFacts(materials).numbers)
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = (json as { transcript?: unknown }).transcript
    const transcript = (Array.isArray(raw) ? raw : []).flatMap((turn) =>
      isText(turn?.text) && typeof turn.speakerId === 'string'
        ? [{ speakerId: turn.speakerId, text: turn.text.trim() }]
        : []
    )
    if (transcript.length < 8 || transcript.length > 30) {
      return {
        problem: 'transcript 는 발언 12~20개여야 합니다',
        quote: `발언 ${transcript.length}개`
      }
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
          '회의 자료의 내용이 논의에 쓰이지 않았습니다. 자료의 항목 이름과 수치를 발언에서 씁니다',
        // What was left out: the file itself.
        quote: materials.find((material) => material.text)?.name
      }
    }
    const glued = gluedParticle(transcript.map((turn) => turn.text).join('\n'))
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    }
    // A weekday the calendar does not give the date is put right here: the date wins, and nothing is asked again.
    const dated = transcript.map((turn) => ({
      ...turn,
      text: withCalendarWeekdays(turn.text, meeting.day)
    }))
    const invented = inventedFigures(dated.map((turn) => turn.text).join('\n'), allowed)
    if (invented.length === 0) {
      return { value: { transcript: dated } }
    }
    // Without the sentences that hold a made-up figure the discussion still stands, when enough of it is left.
    const kept = dated
      .map((turn) => ({ ...turn, text: withoutSentences(turn.text, invented) }))
      .filter((turn) => turn.text)
    return {
      problem: `${invented.map((figure) => `「${figure}」`).join(', ')}: 회의에 주어진 것에 없고 그것에서 계산되지도 않는 수치입니다. 이 수치가 든 문장만 고칩니다: 주어진 수치로 바꾸거나, 모른다고 말하고 누가 확인할지를 정합니다`,
      quote: invented[0],
      ...(kept.length >= 8 ? { rescued: { transcript: kept } } : {})
    }
  }
}
