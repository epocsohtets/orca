import type { SettlementSummary } from '../../../../shared/task-agent/task-agent-types'
import type { HomeTask } from './home-board'
import type { HomeLoopWork, HomeTaskLoop } from './home-task-loop'
import type { HomeLoopScript } from './home-task-loop-script'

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

export const WIKI_FILE = '목차안.md'

/** A file as a link in an agent's markdown, which the chat opens; its bare name while it is not written yet. */
export function agentFileLink(name: string, filePath: string | null | undefined): string {
  return filePath ? `[${name}](<${filePath}>)` : `「${name}」`
}

const workFile = (loop?: HomeTaskLoop): string | null =>
  loop?.work && 'file' in loop.work ? loop.work.file : null
const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`
const byTeam = (loop?: HomeTaskLoop): boolean => loop?.answer?.choiceId === 'b'

const WIKI_SECTIONS: Record<'work' | 'team', { name: string; docs: string[] }[]> = {
  work: [
    { name: '처음 오신 분', docs: ['입사 첫 주', '계정과 장비', '자주 묻는 질문'] },
    { name: '일하는 방식', docs: ['회의와 보고', '결재', '휴가와 근태'] },
    { name: '개발', docs: ['저장소와 배포', '코드 리뷰', '장애 대응'] },
    { name: '제품', docs: ['제품 소개', '출시 기록', '고객 문의 답변'] },
    { name: '운영', docs: ['보안 규칙', '사무실과 비품', '서식'] }
  ],
  team: [
    { name: '공통', docs: ['처음 오신 분', '휴가와 근태', '보안 규칙', '서식'] },
    { name: '경영지원팀', docs: ['결재', '사무실과 비품', '구매'] },
    { name: '개발팀', docs: ['저장소와 배포', '코드 리뷰', '장애 대응'] },
    { name: '제품팀', docs: ['제품 소개', '출시 기록', '요구사항 문서'] },
    { name: '영업팀', docs: ['고객사 목록', '제안서 서식', '고객 문의 답변'] }
  ]
}

function wikiOutline(loop?: HomeTaskLoop): {
  lead: string
  move: string
  sections: { name: string; docs: string[] }[]
} {
  return byTeam(loop)
    ? {
        lead: '팀으로 다섯 갈래로 나눴습니다.',
        move: '여러 팀이 같이 보는 규칙(보안, 결재 순서)은 「공통」으로 올립니다.',
        sections: WIKI_SECTIONS.team
      }
    : {
        lead: '하는 일로 다섯 갈래로 나눴습니다.',
        move: '팀마다 따로 있는 온보딩 문서는 「처음 오신 분」 한 곳으로 모읍니다.',
        sections: WIKI_SECTIONS.work
      }
}

export function wikiMarkdown(loop?: HomeTaskLoop): string {
  const { lead, move, sections } = wikiOutline(loop)
  return [
    '# 사내 위키 목차안',
    '',
    lead,
    '',
    ...sections.flatMap((section, index) => [
      `## ${index + 1}. ${section.name}`,
      '',
      ...section.docs.map((doc) => `- ${doc}`),
      ''
    ]),
    '## 옮길 문서',
    '',
    `- ${move}`,
    '- 1년 넘게 고치지 않은 문서는 「보관」 갈래로 옮기고, 목차에서는 뺍니다.',
    '',
    '## 정할 것',
    '',
    '- 갈래마다 문서를 관리할 사람',
    '- 목차를 바꾼 뒤 옛 주소로 들어온 사람을 새 문서로 보내는 방법',
    ''
  ].join('\n')
}

function wikiScript(loop?: HomeTaskLoop): HomeLoopScript {
  const { lead, move, sections } = wikiOutline(loop)
  return {
    plan: `이렇게 진행하겠습니다.\n\n1. 위키의 큰 갈래를 정합니다.\n2. 갈래마다 들어갈 문서와 옮길 문서를 나눕니다.\n3. 목차안을 업무 폴더에 「${WIKI_FILE}」로 둡니다.`,
    question: '위키의 큰 갈래를 무엇으로 나눌까요?',
    choices: [
      { id: 'a', label: '하는 일로 나누기', recommended: true },
      { id: 'b', label: '팀으로 나누기' }
    ],
    draft: `**사내 위키 목차안**\n\n${lead} ${agentFileLink(WIKI_FILE, workFile(loop))}를 업무 폴더에 두었습니다.\n\n${sections
      .map((section, index) => `${index + 1}. ${section.name}: ${section.docs.join(', ')}`)
      .join('\n')}\n\n${move}`,
    next: '',
    output: '사내 위키 목차안',
    note: `사내 위키 목차안을 썼습니다. ${lead.replace('나눴습니다.', '나눴습니다')}: ${sections
      .map((section) => section.name)
      .join(', ')}. 검토를 부탁드립니다.`
  }
}

function settlementResult(work: HomeLoopWork | undefined): { draft: string; note: string } {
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
  const outliers =
    s.outliers.length === 0
      ? `이상값은 없습니다(${s.ruleText}).`
      : `이상값 ${s.outliers.length}줄(${s.ruleText}):\n${s.outliers
          .map(
            (row) =>
              `- ${row.date ? `${row.date} ` : ''}${row.category} 「${row.memo}」 ${won(row.amount)}: ${row.reason}`
          )
          .join('\n')}`
  return {
    draft: `**${s.sourceName.replace(/\.xlsx$/i, '')} 정리**\n\n${agentFileLink(s.sourceName, s.resultPath.replace(/[^\\/]+$/, s.sourceName))}의 ${s.rowCount}줄을 읽었습니다. 합계는 ${won(s.total)}입니다.\n\n분류별 합계:\n${s.categories
      .map((entry) => `- ${entry.name} ${entry.count}건 ${won(entry.sum)}`)
      .join(
        '\n'
      )}\n\n${outliers}\n\n정리 파일 ${agentFileLink(s.resultName, s.resultPath)}를 업무 폴더에 두었습니다.`,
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
    followUp: (said) => settlementResult(said.work).draft
  }
}

/** The demo task's own script; null for a task that is not one of the demo's. */
export function homeDemoTaskScript(task: HomeTask, loop?: HomeTaskLoop): HomeLoopScript | null {
  const kind = homeDemoTaskKind(task.title)
  return kind === 'wiki' ? wikiScript(loop) : kind === 'settlement' ? settlementScript(loop) : null
}
