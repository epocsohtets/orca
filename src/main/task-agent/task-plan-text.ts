import type { TaskAgentBrief, TaskAgentPlan } from '../../shared/task-agent/work-text-types'
import { bodyChecklist, isoDay, norm, taskContext } from './task-agent-text'
import { withCalendarWeekdays, withKoreanDates } from './work-text-figures'
import { gluedParticle, isText, type Checked } from './work-text-json'
import type { WorkTextMaterial } from './work-text-materials'

export function taskPlanPrompt(
  brief: TaskAgentBrief,
  materials: readonly WorkTextMaterial[],
  fileName: string
): string {
  return [
    taskContext(brief, materials),
    '',
    '이 업무를 담당자 대신 맡았습니다. 일을 시작하기 전에 계획과 질문 하나를 냅니다.',
    '폴더에 메일 파일이 있으면 그 메일이 이 업무의 요청입니다: 메일의 요청과 기한을 계획에 넣습니다.',
    `일의 결과는 업무 폴더의 「${fileName}」 문서 하나로 나옵니다. 고친 표나 양식도 그 문서 안에 들어갑니다. 폴더의 다른 파일은 읽기만 하고, 고치거나 새로 만들지 않습니다.`,
    '',
    '본문은 배경 한 문단, 체크리스트(`- [ ]` 아직 안 한 일, `- [x]` 끝난 일), 「완료 기준: … 참고: …」 한 줄로 되어 있습니다. 없는 부분도 있습니다.',
    '',
    '{"steps": ["…"], "question": "…", "choices": [{"label": "…", "recommended": true}]}',
    '',
    '- steps: 아직 하지 않은 일을 하는 순서대로 2~5개. 체크리스트가 있으면 체크되지 않은 줄을 본문의 말 그대로 살립니다(괄호 안 조건 포함). 끝난 줄(`- [x]`)은 넣지 않습니다. 모든 줄이 끝났으면 완료 기준을 채웠는지 확인하는 일이 남은 일입니다. 체크리스트가 없으면 배경과 완료 기준에서 이 업무의 할 일을 뽑습니다. 각 줄은 명사로 끝나는 짧은 한 줄입니다.',
    '- question: 결과 문서를 쓰려면 꼭 알아야 하는데 본문, 파일, 대화 어디에도 답이 없는 정보 한 가지를 묻습니다. 본문이나 파일을 읽으면 알 수 있는 것은 묻지 않습니다. inAX 댓글이 이미 답한 것도 묻지 않습니다(댓글에서 나누는 기준을 정했으면 그 기준을 묻지 않고 계획에 넣습니다). 허락을 구하는 질문, 누가 읽을지나 어느 항목부터 할지처럼 어느 업무에나 할 수 있는 질문은 쓰지 않습니다. 파일을 덮어쓸지, 어떤 이름으로 저장할지도 묻지 않습니다. 문서에 꼭 들어가야 하는 이름, 날짜, 수치, 범위가 본문과 파일에 없으면 질문은 바로 그것을 묻습니다: 문서에 빈칸으로 남기는 것보다 묻는 것이 먼저입니다. 이 업무의 낱말이 들어간 한 문장이고 물음표로 끝납니다. 날짜는 「12월 3일」처럼 씁니다.',
    '- choices: 그 질문의 실제 답이 될 서로 다른 2~3개. 각 25자 이내. 그중 가장 그럴듯한 하나만 recommended 가 true 입니다.'
  ].join('\n')
}

const GENERIC_QUESTION =
  /누가 읽|누구를 위해|어느 항목부터|무엇부터 할까|진행해도 될까|시작해도 될까/

/** A question about saving files: the app writes one document, so no answer to it could be kept. */
const FILE_QUESTION = /덮어쓸|덮어쓰|저장할까|새 파일|다른 이름으로/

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
      return { problem: `「${glued}」처럼 마침표 뒤에 조사가 붙었습니다`, quote: glued }
    }
    // A date is said as people say it, put right here rather than asked for again.
    const dated = (text: string): string =>
      withCalendarWeekdays(withKoreanDates(text.trim()), isoDay(new Date()))
    return {
      value: {
        steps: steps.map(dated),
        question: dated(raw.question),
        choices: choices.map((choice) => ({ ...choice, label: dated(choice.label) }))
      }
    }
  }
}
