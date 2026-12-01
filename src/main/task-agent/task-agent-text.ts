import type { SettlementSummary } from '../../shared/task-agent/task-agent-types'
import type {
  TaskAgentBrief,
  TaskAgentDocument,
  TaskAgentPlan
} from '../../shared/task-agent/work-text-types'
import { materialsBlock, type WorkTextMaterial } from './work-text-materials'
import { emptySection, gluedParticle, isText, type Checked } from './work-text-json'

/** The body's checklist lines, as inAX renders them: `- [ ] …` and `- [x] …`. */
export function bodyChecklist(body: string): { text: string; done: boolean }[] {
  return body.split('\n').flatMap((line) => {
    const item = /^\s*[-*]\s*\[([ xX])\]\s*(.+)$/.exec(line)
    return item ? [{ text: item[2].trim(), done: item[1] !== ' ' }] : []
  })
}

/** The task as the model reads it: what inAX holds, the folder's files, and the conversation so far. */
export function taskContext(brief: TaskAgentBrief, materials: readonly WorkTextMaterial[]): string {
  const chat = brief.chat.length
    ? brief.chat
        .map((line) => `${line.by === 'me' ? '담당자' : '에이전트'}: ${line.text}`)
        .join('\n')
    : '(없음)'
  return [
    '<업무>',
    `제목: ${brief.title}`,
    `상태: ${brief.status}`,
    `마감: ${brief.due ?? '없음'}`,
    '본문:',
    brief.body.trim() || '(본문 없음)',
    '</업무>',
    materialsBlock('업무_폴더의_파일', materials),
    '<지금까지의_대화>',
    chat,
    '</지금까지의_대화>'
  ].join('\n')
}

export function taskPlanPrompt(
  brief: TaskAgentBrief,
  materials: readonly WorkTextMaterial[],
  fileName: string
): string {
  return [
    taskContext(brief, materials),
    '',
    '이 업무를 담당자 대신 맡았습니다. 일을 시작하기 전에 계획과 질문 하나를 냅니다.',
    `일의 결과는 업무 폴더의 「${fileName}」 문서 하나로 나옵니다. 고친 표나 양식도 그 문서 안에 들어갑니다. 폴더의 다른 파일은 읽기만 하고, 고치거나 새로 만들지 않습니다.`,
    '',
    '본문은 배경 한 문단, 체크리스트(`- [ ]` 아직 안 한 일, `- [x]` 끝난 일), 「완료 기준: … 참고: …」 한 줄로 되어 있습니다. 없는 부분도 있습니다.',
    '',
    '{"steps": ["…"], "question": "…", "choices": [{"label": "…", "recommended": true}]}',
    '',
    '- steps: 아직 하지 않은 일을 하는 순서대로 2~5개. 체크리스트가 있으면 체크되지 않은 줄을 본문의 말 그대로 살립니다(괄호 안 조건 포함). 끝난 줄(`- [x]`)은 넣지 않습니다. 모든 줄이 끝났으면 완료 기준을 채웠는지 확인하는 일이 남은 일입니다. 체크리스트가 없으면 배경과 완료 기준에서 이 업무의 할 일을 뽑습니다. 각 줄은 명사로 끝나는 짧은 한 줄입니다.',
    '- question: 결과 문서를 쓰려면 꼭 알아야 하는데 본문, 파일, 대화 어디에도 답이 없는 정보 한 가지를 묻습니다. 본문이나 파일을 읽으면 알 수 있는 것은 묻지 않습니다. 허락을 구하는 질문, 누가 읽을지나 어느 항목부터 할지처럼 어느 업무에나 할 수 있는 질문은 쓰지 않습니다. 파일을 덮어쓸지, 어떤 이름으로 저장할지도 묻지 않습니다. 이 업무의 낱말이 들어간 한 문장이고 물음표로 끝납니다.',
    '- choices: 그 질문의 실제 답이 될 서로 다른 2~3개. 각 25자 이내. 그중 가장 그럴듯한 하나만 recommended 가 true 입니다.'
  ].join('\n')
}

const GENERIC_QUESTION =
  /누가 읽|누구를 위해|어느 항목부터|무엇부터 할까|진행해도 될까|시작해도 될까/

/** A question about saving files: the app writes one document, so no answer to it could be kept. */
const FILE_QUESTION = /덮어쓸|덮어쓰|저장할까|새 파일|다른 이름으로/

const norm = (text: string): string => text.replace(/\s+/g, '')

export function checkTaskPlan(brief: TaskAgentBrief): (json: unknown) => Checked<TaskAgentPlan> {
  const done = bodyChecklist(brief.body)
    .filter((item) => item.done)
    .map((item) => norm(item.text))
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = json as Partial<TaskAgentPlan>
    const steps = Array.isArray(raw.steps) ? raw.steps.filter(isText).map((s) => s.trim()) : []
    if (steps.length < 2 || steps.length > 6 || steps.some((step) => step.length > 90)) {
      return { problem: 'steps 는 90자 이내의 줄 2~5개여야 합니다' }
    }
    const repeated = steps.find((step) => done.includes(norm(step)))
    if (repeated) {
      return { problem: `「${repeated}」는 이미 끝난 항목입니다. steps 에 넣지 않습니다` }
    }
    if (!isText(raw.question) || !/[?？]\s*$/.test(raw.question)) {
      return { problem: 'question 은 물음표로 끝나는 한 문장이어야 합니다' }
    }
    if (GENERIC_QUESTION.test(raw.question)) {
      return {
        problem: 'question 이 어느 업무에나 할 수 있는 질문입니다. 이 업무에만 맞는 정보를 묻습니다'
      }
    }
    if (FILE_QUESTION.test(raw.question)) {
      return {
        problem:
          'question 이 파일을 어떻게 저장할지 묻습니다. 결과는 문서 하나이므로 일의 내용에 필요한 정보를 묻습니다'
      }
    }
    const choices = (Array.isArray(raw.choices) ? raw.choices : []).flatMap((choice) =>
      isText(choice?.label)
        ? [{ label: choice.label.trim(), recommended: choice.recommended === true }]
        : []
    )
    if (
      choices.length < 2 ||
      choices.length > 3 ||
      new Set(choices.map((choice) => choice.label)).size !== choices.length ||
      choices.some((choice) => choice.label.length > 40)
    ) {
      return { problem: 'choices 는 서로 다른 40자 이내의 답 2~3개여야 합니다' }
    }
    if (choices.filter((choice) => choice.recommended).length !== 1) {
      return { problem: 'choices 가운데 정확히 하나만 recommended 가 true 여야 합니다' }
    }
    const glued = gluedParticle([...steps, raw.question].join('\n'))
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
    }
    return { value: { steps, question: raw.question.trim(), choices } }
  }
}

const DOCUMENT_RULES = [
  '- 이 문서는 계획을 다시 적는 문서가 아닙니다. 업무의 결과물입니다. 본문이 요구하는 일을, 받은 자료로 할 수 있는 데까지 실제로 해서 그 결과를 씁니다. 표를 고치는 업무면 고친 표를, 분류하는 업무면 분류한 결과를, 목차를 짜는 업무면 목차 자체를, 양식을 맞추는 업무면 맞춘 양식을 씁니다.',
  '- 폴더의 파일을 실제로 읽고, 그 안의 이름, 항목, 수치를 그대로 씁니다. 파일에 없는 수치는 쓰지 않습니다.',
  '- 본문에 적힌 조건(개수, 범위, 기한 등)을 지킵니다.',
  '- 자료가 없어서 하지 못한 일은 문서 끝의 「## 확인이 필요한 것」에 무엇이 있으면 끝낼 수 있는지 적습니다. 하지 못한 일이 없으면 이 절을 만들지 않습니다.',
  '- 내용이 없는 절을 만들지 않습니다. 절의 제목은 이 업무의 낱말로 짓습니다. 「진행 순서」, 「배경」, 「개요」처럼 본문을 옮겨 적는 절은 만들지 않습니다.',
  '- 이미 끝난 항목(`- [x]`)의 일은 다시 하지 않습니다.',
  '- 결과는 이 문서 하나입니다. 고친 표나 양식은 이 문서 안에 넣고, 다른 파일을 만들었거나 저장했다고 쓰지 않습니다.',
  '- markdown 으로 쓰고 첫 줄은 「# 제목」입니다.'
]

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
    '{"document": "…", "message": "…"}',
    '',
    '- document: 그 문서의 전체 내용입니다.',
    ...DOCUMENT_RULES,
    `- message: 담당자에게 대화로 남기는 한 줄입니다. 무엇을 했는지 한 문장으로 쓰고, 파일 이름 「${fileName}」을 꼭 한 번 넣습니다.`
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
    '{"document": "…", "message": "…"}',
    '',
    '- document: 고친 뒤의 문서 전체입니다.',
    ...DOCUMENT_RULES,
    `- message: 무엇을 어떻게 고쳤는지 한 문장으로 쓰고, 파일 이름 「${fileName}」을 꼭 한 번 넣습니다.`
  ].join('\n')
}

export function checkTaskDocument(
  fileName: string,
  /** The document before a revision: one that comes back unchanged did not do what was asked. */
  before?: string
): (json: unknown) => Checked<TaskAgentDocument> {
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const raw = json as Partial<TaskAgentDocument>
    if (!isText(raw.document) || !isText(raw.message)) {
      return { problem: 'document 와 message 가 모두 있어야 합니다' }
    }
    const document = raw.document.trim()
    const message = raw.message.trim()
    if (!document.startsWith('# ') || document.length < 150) {
      return { problem: 'document 는 「# 제목」으로 시작하는 실제 내용이어야 합니다' }
    }
    const empty = emptySection(document)
    if (empty) {
      return { problem: `「${empty}」 절에 내용이 없습니다. 내용을 쓰거나 절을 지웁니다` }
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
    const glued = gluedParticle(`${document}\n${message}`)
    if (glued) {
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
    }
    return { value: { document: `${document}\n`, message } }
  }
}

const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`

/** The settlement's numbers as the code computed them: the only figures its explanation may hold. */
export function settlementFacts(summary: SettlementSummary): string {
  return [
    `읽은 파일: ${summary.sourceName}`,
    `정리 파일: ${summary.resultName}`,
    `읽은 줄: ${summary.rowCount}줄${summary.counted ? ` (분류마다 한 줄로 합친 표, 모두 ${summary.categories.reduce((sum, entry) => sum + entry.count, 0)}건)` : ''}`,
    `합계: ${won(summary.total)}`,
    '분류별 합계:',
    ...summary.categories.map((entry) => `- ${entry.name}: ${entry.count}건, ${won(entry.sum)}`),
    ...(summary.check
      ? [
          `같은 폴더의 요약 파일 ${summary.check.sourceName}: ${summary.check.count}건, ${won(summary.check.total)}`
        ]
      : []),
    ...(summary.counted
      ? ['이상값: 분류마다 한 줄로 합친 표라서 찾지 않았음']
      : [`이상값 기준: ${summary.ruleText}`, `이상값: ${summary.outliers.length}줄`]),
    ...summary.outliers.map(
      (row) =>
        `- ${row.line}번째 줄, ${row.date || '날짜 없음'}, ${row.category}, 「${row.memo}」, ${won(row.amount)}: ${row.reason}`
    )
  ].join('\n')
}

export function settlementNotePrompt(title: string, summary: SettlementSummary): string {
  return [
    `<업무 제목>${title}</업무 제목>`,
    '<계산_결과>',
    settlementFacts(summary),
    '</계산_결과>',
    '',
    '위 계산은 앱이 엑셀 파일에서 직접 했습니다. 이 결과를 담당자에게 대화로 알리는 글을 씁니다.',
    '',
    '{"text": "…"}',
    '',
    '- 숫자는 위 계산 결과에 있는 것만 씁니다. 더하거나 빼거나 나누어 새 숫자를 만들지 않습니다. 비율, 평균, 차이를 계산하지 않습니다.',
    '- 금액은 계산 결과에 적힌 모양 그대로(예: 1,250,000원) 씁니다. 「125만 원」처럼 바꿔 쓰지 않습니다.',
    '- 번호 목록을 쓰지 않습니다. 나열은 `- ` 로 합니다.',
    '- 합계, 분류별 합계, 이상값(있으면 줄마다 왜 이상값인지)을 담습니다. 이상값이 없거나 찾지 않았으면 그렇게 씁니다. 같은 폴더의 요약 파일이 있으면 건수와 합계가 같은지 다른지 씁니다.',
    `- 두 파일 이름 ${summary.sourceName} 과 ${summary.resultName} 을 각각 한 번씩 그대로 넣습니다.`,
    '- markdown, 12줄 이내입니다. 제목 줄은 쓰지 않습니다.'
  ].join('\n')
}

/** Every run of digits in a text, without its thousands separators. */
export function numbersIn(text: string): string[] {
  // 「03」 and 「3」 are one number: a date's day is written both ways.
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((found) =>
    String(Number(found[0].replace(/,/g, '')))
  )
}

export function checkSettlementNote(
  summary: SettlementSummary
): (json: unknown) => Checked<{ text: string }> {
  const allowed = new Set(numbersIn(settlementFacts(summary)))
  return (json) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a parsed reply; every field read from it is tested below before it is used
    const text = (json as { text?: unknown }).text
    if (!isText(text)) {
      return { problem: 'text 가 있어야 합니다' }
    }
    const invented = numbersIn(text).find((number) => !allowed.has(number))
    if (invented !== undefined) {
      return {
        problem: `숫자 ${invented} 은 계산 결과에 없습니다. 계산 결과에 있는 숫자만 그 모양 그대로 씁니다`
      }
    }
    for (const name of [summary.sourceName, summary.resultName]) {
      if (text.split(name).length !== 2) {
        return { problem: `파일 이름 ${name} 이 정확히 한 번 있어야 합니다` }
      }
    }
    const glued = gluedParticle(text)
    return glued
      ? { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다` }
      : { value: { text: text.trim() } }
  }
}
