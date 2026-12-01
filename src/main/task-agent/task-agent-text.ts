import type {
  TaskAgentBrief,
  TaskAgentDocument,
  TaskAgentPlan,
  TaskCommentBrief
} from '../../shared/task-agent/work-text-types'
import { materialsBlock, type WorkTextMaterial } from './work-text-materials'
import {
  blankLeftIn,
  emptySection,
  gluedParticle,
  isText,
  unknownFileName,
  type Checked,
  proseOf
} from './work-text-json'
import {
  calendarLines,
  figureCheck,
  figuresToConfirm,
  inProse,
  inventedFigures,
  tableFacts,
  tablesOf,
  withCalendarWeekdays,
  withKoreanDates
} from './work-text-figures'

/** The body's checklist lines, as inAX renders them: `- [ ] …` and `- [x] …`. */
export function bodyChecklist(body: string): { text: string; done: boolean }[] {
  return body.split('\n').flatMap((line) => {
    const item = /^\s*[-*]\s*\[([ xX])\]\s*(.+)$/.exec(line)
    return item ? [{ text: item[2].trim(), done: item[1] !== ' ' }] : []
  })
}

/** A day as people write it: 12월 3일(목). */
export function koreanDay(date: Date): string {
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일(${'일월화수목금토'[date.getDay()]})`
}

export const isoDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/**
 * A task's inAX comments with what they are: decisions already made. A later comment outweighs the body it
 * changes, and nothing a comment answers is asked again.
 */
export function commentsBlock(comments: readonly TaskCommentBrief[] | undefined): string[] {
  return comments?.length
    ? [
        '<inAX_댓글>',
        '이 업무에 달린 댓글입니다(오래된 것부터). 댓글은 이미 정해진 것입니다: 본문과 다르면 나중에 쓴 댓글을 따르고, 댓글이 답한 것은 다시 묻지 않습니다.',
        ...comments.map((comment) => `- ${comment.author} (${comment.on}): ${comment.text}`),
        '</inAX_댓글>'
      ]
    : []
}

/** The task as the model reads it: what inAX holds, the folder's files, and the conversation so far. */
export function taskContext(brief: TaskAgentBrief, materials: readonly WorkTextMaterial[]): string {
  const chat = brief.chat.length
    ? brief.chat
        .map((line) => `${line.by === 'me' ? '담당자' : '에이전트'}: ${line.text}`)
        .join('\n')
    : '(없음)'
  return [
    `오늘: ${koreanDay(new Date())}`,
    `달력(요일은 여기서 읽습니다): ${calendarLines(isoDay(new Date()))}`,
    '<업무>',
    `제목: ${brief.title}`,
    `상태: ${brief.status}`,
    `마감: ${brief.due ?? '없음'}`,
    '본문:',
    brief.body.trim() || '(본문 없음)',
    '</업무>',
    ...commentsBlock(brief.comments),
    materialsBlock('업무_폴더의_파일', materials),
    ...(tableFacts(materials).lines.length > 0
      ? [
          '<파일에서_센_값>',
          '앱이 표에서 직접 센 값입니다. 합계와 개수는 이 값을 씁니다.',
          ...tableFacts(materials).lines,
          '</파일에서_센_값>'
        ]
      : []),
    '<지금까지의_대화>',
    chat,
    '</지금까지의_대화>'
  ].join('\n')
}

export const norm = (text: string): string => text.replace(/\s+/g, '')

const DOCUMENT_RULES = [
  '- 이 문서는 계획을 다시 적는 문서가 아닙니다. 업무의 결과물입니다. 본문이 요구하는 일을, 받은 자료로 할 수 있는 데까지 실제로 해서 그 결과를 씁니다. 표를 고치는 업무면 고친 표를, 분류하는 업무면 분류한 결과를, 목차를 짜는 업무면 목차 자체를, 양식을 맞추는 업무면 맞춘 양식을 씁니다.',
  '- 폴더의 파일을 실제로 읽고, 그 안의 이름, 항목, 수치를 그대로 씁니다.',
  '- 입력에 없고 입력에서 계산되지도 않는 수치(비율, 금액, 건수, 기간)를 사실처럼 쓰지 않습니다. 그런 수치가 필요한 곳은 문장으로 단정하지 않고, 「## 확인이 필요한 것」에 무엇을 누구에게 확인할지로 적습니다.',
  '- 본문에 적힌 조건(개수, 범위, 기한 등)을 지킵니다. inAX 댓글에서 정한 것(나누는 기준, 바뀐 날짜 등)은 본문과 같은 무게의 조건이고, 본문과 다르면 댓글을 따릅니다.',
  '- 자료가 없어서 하지 못한 일은 문서 끝의 「## 확인이 필요한 것」에 무엇이 있으면 끝낼 수 있는지 적습니다. 하지 못한 일이 없으면 이 절을 만들지 않습니다.',
  '- 내용이 없는 절을 만들지 않습니다. 절의 제목은 이 업무의 낱말로 짓습니다. 「진행 순서」, 「배경」, 「개요」처럼 본문을 옮겨 적는 절은 만들지 않습니다.',
  '- 이미 끝난 항목(`- [x]`)의 일은 다시 하지 않습니다.',
  '- 결과는 이 문서 하나입니다. 고친 표나 양식은 이 문서 안에 넣고, 다른 파일을 만들었거나 저장했다고 쓰지 않습니다.',
  '- 날짜는 글에서 「12월 3일」처럼 씁니다. 요일이 도움이 되면 「12월 3일(목)」로 씁니다. 2026-12-03 꼴은 표의 칸과 파일 이름에서만 씁니다.',
  '- 폴더에 없고 위 입력 어디에도 이름이 나오지 않은 파일은 말하지 않습니다. 그런 파일을 「받지 못했다」, 「대조하지 못했다」고도 쓰지 않습니다. 폴더에 메일 파일이 있으면 그 메일의 본문과 기한이 이 업무의 요청입니다.',
  '- 「○○」, 「___」 같은 빈칸을 남기지 않습니다. 모르는 것은 「확인이 필요한 것」에 무엇을 누구에게 확인할지로 적습니다.',
  '- 문서는 받는 사람이 읽을 결과물입니다. 「담당자 답에 따라」처럼 이 대화의 경과를 문서에 쓰지 않습니다.',
  '- markdown 으로 쓰고 첫 줄은 「# 제목」입니다.',
  '- 돌려주기 전에 본문의 요구를 한 줄씩 문서와 대조합니다: 체크되지 않은 체크리스트 줄 하나하나(괄호 안 조건 포함)와 완료 기준. 어긋난 곳이 있으면 문서를 고친 뒤에 냅니다.'
]

const REQUIREMENTS_RULE =
  '- requirements: 그 대조의 결과입니다. 본문의 체크되지 않은 체크리스트 줄마다 하나씩, line 은 그 줄을 본문 그대로, met 은 문서가 그 요구를 채웠는지, where 는 채운 절의 제목(채우지 못했으면 까닭)입니다. 체크리스트가 없으면 빈 배열입니다.'

export function taskDocumentPrompt(
  brief: TaskAgentBrief,
  materials: readonly WorkTextMaterial[],
  plan: TaskAgentPlan,
  answer: string,
  fileName: string
): string {
  return [
    taskContext(brief, materials),
    '<계획>',
    ...plan.steps.map((step, index) => `${index + 1}. ${step}`),
    '</계획>',
    '<질문과_답>',
    `에이전트의 질문: ${plan.question}`,
    `담당자의 답: ${answer}`,
    '</질문과_답>',
    '',
    `계획대로 일을 하고, 결과를 업무 폴더의 「${fileName}」 문서로 씁니다. 파일은 앱이 저장합니다.`,
    '',
    '{"document": "…", "message": "…", "requirements": [{"line": "…", "met": true, "where": "…"}]}',
    '',
    '- document: 그 문서의 전체 내용입니다.',
    ...DOCUMENT_RULES,
    REQUIREMENTS_RULE,
    `- message: 담당자에게 대화로 남기는 한 줄입니다. 무엇을 했는지 짧은 한 문장(80자 안팎)으로 쓰고, 파일 이름 「${fileName}」을 꼭 한 번 넣습니다.`
  ].join('\n')
}

export function taskRevisionPrompt(
  brief: TaskAgentBrief,
  materials: readonly WorkTextMaterial[],
  fileName: string,
  document: string,
  line: string
): string {
  return [
    taskContext(brief, materials),
    `<지금의_문서 이름="${fileName}">`,
    document,
    '</지금의_문서>',
    '<담당자가_방금_쓴_말>',
    line,
    '</담당자가_방금_쓴_말>',
    '',
    `담당자의 말대로 「${fileName}」 문서를 고칩니다. 말한 곳만 고치고 나머지는 그대로 둡니다. 폴더에 새 파일이 있으면 그 내용도 씁니다.`,
    '',
    '{"document": "…", "message": "…", "requirements": [{"line": "…", "met": true, "where": "…"}]}',
    '',
    '- document: 고친 뒤의 문서 전체입니다.',
    ...DOCUMENT_RULES,
    REQUIREMENTS_RULE,
    `- message: 무엇을 어떻게 고쳤는지 한 문장으로 쓰고, 파일 이름 「${fileName}」을 꼭 한 번 넣습니다.`
  ].join('\n')
}

export function checkTaskDocument(
  fileName: string,
  given: {
    brief: TaskAgentBrief
    materials: readonly WorkTextMaterial[]
    /** The document before a revision: one that comes back unchanged did not do what was asked. */
    before?: string
  }
): (json: unknown) => Checked<TaskAgentDocument> {
  const { before } = given
  const open = bodyChecklist(given.brief.body).filter((item) => !item.done)
  // Every file name the writer could have read: the folder, the task, the conversation, and its own document.
  const named = [
    fileName,
    given.brief.title,
    given.brief.body,
    before ?? '',
    ...given.brief.chat.map((line) => line.text),
    ...(given.brief.comments ?? []).map((comment) => comment.text),
    ...given.materials.map((material) => `${material.name}\n${material.text ?? ''}`)
  ].join('\n')
  const facts = tableFacts(given.materials).numbers
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = json as Partial<TaskAgentDocument>
    if (!isText(raw.document) || !isText(raw.message)) {
      return { problem: 'document 와 message 가 모두 있어야 합니다' }
    }
    // Dates are put right here, not asked for again: in sentences the ISO form becomes 12월 3일, and a weekday the
    // calendar does not give the date becomes the calendar's.
    const dated = (line: string): string =>
      withCalendarWeekdays(withKoreanDates(line), isoDay(new Date()))
    const document = inProse(raw.document.trim(), dated)
    const message = dated(raw.message.trim())
    if (!document.startsWith('# ') || document.length < 150) {
      return { problem: 'document 는 「# 제목」으로 시작하는 실제 내용이어야 합니다' }
    }
    const empty = emptySection(document)
    if (empty) {
      return {
        problem: `「${empty}」 절에 내용이 없습니다. 내용을 쓰거나 절을 지웁니다`,
        quote: empty
      }
    }
    if (before !== undefined && document === before.trim()) {
      return { problem: '문서가 고쳐지지 않았습니다. 담당자의 말대로 고칩니다' }
    }
    if (message.includes('\n') || message.length > 240) {
      return { problem: 'message 는 한 줄이어야 합니다' }
    }
    if (message.split(fileName).length !== 2) {
      return { problem: `message 에 파일 이름 ${fileName} 이 정확히 한 번 있어야 합니다` }
    }
    const blank = blankLeftIn(document)
    if (blank) {
      return {
        problem: `「${blank}」 같은 빈칸을 남기지 않습니다. 모르는 것은 「확인이 필요한 것」에 무엇을 누구에게 확인할지로 적습니다`,
        quote: blank
      }
    }
    const stranger = unknownFileName(`${document}\n${message}`, named)
    if (stranger) {
      return {
        problem: `${stranger} 은 폴더에도 입력에도 없는 파일입니다. 없는 파일은 말하지 않습니다`,
        quote: stranger
      }
    }
    // The body's own lines come first: each open item is answered for, and one not met is said so in the document.
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const answered = ((json as { requirements?: unknown }).requirements ?? []) as {
      line?: unknown
      met?: unknown
    }[]
    const lines = Array.isArray(answered) ? answered : []
    const answers = (item: string) =>
      lines.find((entry) => isText(entry?.line) && norm(entry.line).includes(norm(item)))
    const skipped = open.find((item) => !answers(item.text))
    if (skipped) {
      return {
        problem: `requirements 에 본문의 「${skipped.text}」 줄이 없습니다. 그 요구를 문서와 대조합니다`,
        quote: skipped.text
      }
    }
    const unmet = open.find((item) => answers(item.text)?.met !== true)
    if (unmet && !/^##\s*확인이 필요한 것/m.test(document)) {
      return {
        problem: `본문의 「${unmet.text}」를 채우지 못했는데 문서에 「## 확인이 필요한 것」이 없습니다. 요구를 채우거나, 무엇이 있어야 채울 수 있는지 그 절에 적습니다`,
        quote: unmet.text
      }
    }
    const glued = gluedParticle(`${document}\n${message}`)
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    }
    // A figure in a sentence must be given, stand in the document's own tables, or be one step from those.
    const allowed = figureCheck(`${named}\n${tablesOf(document)}`, facts)
    const invented = inventedFigures(proseOf(document), allowed)
    if (invented.length > 0) {
      const confirmed = figuresToConfirm(document, invented)
      return {
        problem: `${invented.map((figure) => `「${figure}」`).join(', ')}: 입력에 없고 입력에서 계산되지도 않는 수치입니다. 사실처럼 쓰지 않습니다. 그 문장을 빼고, 「## 확인이 필요한 것」에 무엇을 누구에게 확인할지로 적습니다`,
        quote: invented[0],
        ...(confirmed && !emptySection(confirmed)
          ? { rescued: { document: `${confirmed}\n`, message } }
          : {})
      }
    }
    return { value: { document: `${document}\n`, message } }
  }
}
