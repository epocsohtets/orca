import type { SettlementSummary } from '../../../../shared/task-agent/task-agent-types'
import type { TaskAgentPlan } from '../../../../shared/task-agent/work-text-types'
import type { HomeLoopWork } from './home-task-loop'
import { taskFolderName } from '@/components/work/inax-task-folder-move'

/** A task whose numbers the code computes from a workbook: the model only words what was computed. */
export function isSettlementTask(title: string): boolean {
  return title.includes('정산')
}

/** The result document's file, named for the task; the wiki task's outline keeps the name people know. */
export function homeTaskResultFile(title: string): string {
  return title.includes('위키') && title.includes('목차')
    ? '목차안.md'
    : `${taskFolderName(title)}.md`
}

/** A file as a link in an agent's markdown, which the chat opens; its bare name while it is not written yet. */
export function agentFileLink(name: string, filePath: string | null | undefined): string {
  return filePath ? `[${name}](<${filePath}>)` : `「${name}」`
}

/** A file's name in the model's line, made the link the chat opens; the name may come in 「」. */
export function linkFileName(text: string, name: string, filePath: string): string {
  const link = agentFileLink(name, filePath)
  return text.includes(`「${name}」`) ? text.replace(`「${name}」`, link) : text.replace(name, link)
}

// shortcut: the settlement step's rule is one of two the code can compute, so its plan and question are fixed
// (Korean only, as the task is); ask the model for them when the code takes a rule in words.
export const SETTLEMENT_PLAN: TaskAgentPlan = {
  steps: [
    '업무 폴더의 엑셀 파일 읽기',
    '분류별 합계 계산',
    '이상값 찾기',
    '요약 · 분류별 합계 · 이상값 시트가 있는 정리 파일 작성'
  ],
  question: '이상값은 어떤 기준으로 찾을까요?',
  choices: [
    { label: '같은 분류 다른 줄 평균의 3배가 넘는 금액', recommended: true },
    { label: '한 건에 50만 원이 넘는 금액', recommended: false }
  ]
}

/** The model's explanation of the computed numbers, with the workbooks it names as links. */
export function settlementNoteText(text: string, summary: SettlementSummary): string {
  const beside = (name: string): string => summary.resultPath.replace(/[^\\/]+$/, name)
  const linked = linkFileName(
    linkFileName(text, summary.sourceName, beside(summary.sourceName)),
    summary.resultName,
    summary.resultPath
  )
  return summary.check
    ? linkFileName(linked, summary.check.sourceName, beside(summary.check.sourceName))
    : linked
}

const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`

/** The parts of a settlement result a line can ask for alone, by the words that name them. */
const SETTLEMENT_PARTS = [
  ['categories', /분류/],
  ['outliers', /이상/],
  ['summary', /요약|총액|총합|전체 합계/]
] as const
type SettlementPart = (typeof SETTLEMENT_PARTS)[number][0]

/** The parts `text` asks for; none when it names no part, which asks for the whole result. */
export function settlementPartsAsked(text: string): SettlementPart[] {
  return SETTLEMENT_PARTS.flatMap(([part, words]) => (words.test(text) ? [part] : []))
}

/** The settlement result as the agent says it; with `asked`, only what my line asked to see again. */
export function settlementResult(
  work: HomeLoopWork | undefined,
  asked = ''
): { draft: string; note: string } {
  if (!work) {
    return { draft: '업무 폴더의 엑셀 파일을 읽고 있습니다.', note: '' }
  }
  if ('error' in work) {
    return { draft: `엑셀 파일을 정리하지 못했습니다. ${work.error}`, note: '' }
  }
  if (!work.settlement) {
    return {
      draft:
        '업무 폴더에 엑셀 파일이 없어 정리하지 못했습니다. 파일을 업무 폴더에 넣고 이 대화에 한 줄 쓰면 이어서 정리합니다.',
      note: ''
    }
  }
  const s: SettlementSummary = work.settlement
  const count = s.categories.reduce((sum, entry) => sum + entry.count, 0)
  const beside = (name: string): string =>
    agentFileLink(name, s.resultPath.replace(/[^\\/]+$/, name))
  // The folder's summary sheet beside the line list: the same expenses must come to the same count and sum.
  const check = !s.check
    ? ''
    : s.check.count === count && s.check.total === s.total
      ? ` ${beside(s.check.sourceName)}의 ${s.check.count}건, ${won(s.check.total)}과 같습니다.`
      : ` ${beside(s.check.sourceName)}에는 ${s.check.count}건, ${won(s.check.total)}으로 적혀 있어 서로 다릅니다.`
  const parts: Record<SettlementPart, string> = {
    summary: `${beside(s.sourceName)}의 ${s.rowCount}줄${s.counted ? `(${count}건)` : ''}을 읽었습니다. 합계는 ${won(s.total)}입니다.${check}`,
    categories: `분류별 합계:\n${s.categories
      .map((entry) => `- ${entry.name} ${entry.count}건 ${won(entry.sum)}`)
      .join('\n')}`,
    outliers: s.counted
      ? '분류마다 한 줄로 합친 표라서 이상값은 찾지 않았습니다.'
      : s.outliers.length === 0
        ? `이상값은 없습니다(${s.ruleText}).`
        : `이상값 ${s.outliers.length}줄(${s.ruleText}):\n${s.outliers
            .map(
              (row) =>
                `- ${row.date ? `${row.date} ` : ''}${row.category} 「${row.memo}」 ${won(row.amount)}: ${row.reason}`
            )
            .join('\n')}`
  }
  const only = settlementPartsAsked(asked)
  return {
    draft:
      only.length > 0
        ? only.map((part) => parts[part]).join('\n\n')
        : `**${s.sourceName.replace(/\.xlsx$/i, '')} 정리**\n\n${parts.summary}\n\n${parts.categories}\n\n${parts.outliers}\n\n정리 파일 ${agentFileLink(s.resultName, s.resultPath)}를 업무 폴더에 두었습니다.`,
    note: `${s.sourceName}의 ${s.rowCount}줄을 정리했습니다. 합계 ${won(s.total)}, 이상값 ${s.outliers.length}줄${s.outliers.length ? `(${s.outliers.map((row) => `${row.memo} ${won(row.amount)}`).join(', ')})` : ''}. 검토를 부탁드립니다.`
  }
}
