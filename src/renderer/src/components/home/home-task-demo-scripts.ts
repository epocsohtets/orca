import type { SettlementSummary } from '../../../../shared/task-agent/task-agent-types'
import type { HomeTask } from './home-board'
import type { HomeLoopWork, HomeTaskLoop } from './home-task-loop'
import type { HomeLoopScript } from './home-task-loop-script'
import { WIKI_FILE, wikiLead, wikiOutline, wikiSectionLines } from './home-task-demo-wiki'

// shortcut: the demo's two kinds of task (option 가, 2026-11-30) get a script of their own and do their work for
// real on the task's folder; the words are Korean only, as the demo tasks are. Replace with a real agent session.

export type HomeDemoTaskKind = 'wiki' | 'settlement'

/** Which demo script a task's title calls for; null for every other task. */
export function homeDemoTaskKind(title: string): HomeDemoTaskKind | null {
  if (title.includes('위키') && title.includes('목차')) {
    return 'wiki'
  }
  return title.includes('정산') ? 'settlement' : null
}

/** A file as a link in an agent's markdown, which the chat opens; its bare name while it is not written yet. */
export function agentFileLink(name: string, filePath: string | null | undefined): string {
  return filePath ? `[${name}](<${filePath}>)` : `「${name}」`
}

const workFile = (loop?: HomeTaskLoop): string | null =>
  loop?.work && 'file' in loop.work ? loop.work.file : null
const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`

function wikiScript(loop?: HomeTaskLoop): HomeLoopScript {
  // The result is the outline as my answer left it; lines I write after it revise the file (wikiOutline).
  const { outline } = wikiOutline(loop, Number.NEGATIVE_INFINITY)
  const { lead, move } = wikiLead(outline)
  return {
    plan: `이렇게 진행하겠습니다.\n\n1. 위키의 큰 갈래를 정합니다.\n2. 갈래마다 들어갈 문서와 옮길 문서를 나눕니다.\n3. 목차안을 업무 폴더에 「${WIKI_FILE}」로 둡니다.`,
    question: '위키의 큰 갈래를 무엇으로 나눌까요?',
    choices: [
      { id: 'a', label: '하는 일로 나누기', recommended: true },
      { id: 'b', label: '팀으로 나누기' }
    ],
    draft: `**사내 위키 목차안**\n\n${lead} ${agentFileLink(WIKI_FILE, workFile(loop))}를 업무 폴더에 두었습니다.\n\n${wikiSectionLines(outline)}\n\n${move}`,
    next: '',
    output: '사내 위키 목차안',
    note: `사내 위키 목차안을 썼습니다. ${lead.replace('나눴습니다.', '나눴습니다')}: ${outline.sections
      .map((section) => section.name)
      .join(', ')}. 검토를 부탁드립니다.`,
    // A line I write after the result revises 목차안.md to fit it (home-task-demo-work writes the file).
    followUp: (said) => {
      const revised = wikiOutline(loop, said.at)
      const file = said.work && 'file' in said.work ? said.work.file : null
      const link = agentFileLink(WIKI_FILE, file)
      return `**목차안 고침**\n\n${revised.change?.(link) ?? ''}.\n\n${wikiSectionLines(revised.outline)}`
    }
  }
}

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

function settlementScript(loop?: HomeTaskLoop): HomeLoopScript {
  const { draft, note } = settlementResult(loop?.work)
  return {
    plan: '이렇게 진행하겠습니다.\n\n1. 업무 폴더의 엑셀 파일을 읽습니다.\n2. 분류별 합계를 내고, 이상값을 찾습니다.\n3. 요약, 분류별 합계, 이상값 시트로 정리 파일을 만들어 업무 폴더에 둡니다.',
    question: '이상값은 어떤 기준으로 찾을까요?',
    choices: [
      { id: 'a', label: '같은 분류 다른 줄 평균의 3배 넘는 금액', recommended: true },
      { id: 'b', label: '한 건 50만 원 넘는 금액' }
    ],
    draft,
    next: '',
    output: '정산 자료 정리',
    note,
    // A line I write after the result runs the work again on the folder as it is now (home-task-demo-work).
    followUp: (said) => settlementResult(said.work, said.text).draft
  }
}

const freshScript = (kind: HomeDemoTaskKind, loop?: HomeTaskLoop): HomeLoopScript =>
  kind === 'wiki' ? wikiScript(loop) : settlementScript(loop)

/** The demo task's own script; null for a task that is not one of the demo's. A step that ran shows as kept. */
export function homeDemoTaskScript(
  task: Pick<HomeTask, 'title'>,
  loop?: HomeTaskLoop
): HomeLoopScript | null {
  const kind = homeDemoTaskKind(task.title)
  if (!kind) {
    return null
  }
  const script = freshScript(kind, loop)
  return {
    ...script,
    draft: loop?.work?.text ?? script.draft,
    followUp: (said) => said.work?.text ?? script.followUp?.(said) ?? ''
  }
}

/** The words of the step the work just finished (`saidAt`: the line that asked for it), to keep with the work. */
export function homeDemoStepText(
  kind: HomeDemoTaskKind,
  loop: HomeTaskLoop,
  saidAt?: number
): string {
  const script = freshScript(kind, loop)
  const said = loop.said.find((entry) => entry.at === saidAt)
  return said ? (script.followUp?.(said) ?? '') : (script.draft ?? '')
}
