import type { HomeTaskLoop } from './home-task-loop'
import { homeLoopFollowUps } from './home-task-loop'

// shortcut: the demo wiki task reads my chat lines with a few Korean rules (regroup, remove, add); a line they do not
// cover goes under 「정할 것」. Replace with a real agent session.

export const WIKI_FILE = '목차안.md'

type WikiSection = { name: string; docs: string[] }
export type WikiOutline = { byTeam: boolean; sections: WikiSection[]; asks: string[] }

const WIKI_SECTIONS: Record<'work' | 'team', WikiSection[]> = {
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

const fresh = (byTeam: boolean): WikiOutline => ({
  byTeam,
  sections: WIKI_SECTIONS[byTeam ? 'team' : 'work'].map((section) => ({
    ...section,
    docs: [...section.docs]
  })),
  asks: []
})

export function wikiLead(outline: WikiOutline): { lead: string; move: string } {
  return outline.byTeam
    ? {
        lead: '팀으로 다섯 갈래로 나눴습니다.',
        move: '여러 팀이 같이 보는 규칙(보안, 결재 순서)은 「공통」으로 올립니다.'
      }
    : {
        lead: '하는 일로 다섯 갈래로 나눴습니다.',
        move: '팀마다 따로 있는 온보딩 문서는 「처음 오신 분」 한 곳으로 모읍니다.'
      }
}

/** What one chat line does to the outline, and the sentence that says so; `edited` false when nothing changed. */
export function wikiReviseLine(
  outline: WikiOutline,
  line: string
): { outline: WikiOutline; change: string; edited: boolean } {
  const text = line.trim()
  const toTeam = /팀별|팀\s*(?:으로|기준으로?)\s*(?:다시\s*)?(?:나누|나눠|묶)/.test(text)
  const toWork = /하는\s*일로|업무별|일별/.test(text)
  if (toTeam || toWork) {
    const by = toTeam ? '팀' : '하는 일'
    return toTeam === outline.byTeam
      ? { outline, change: `큰 갈래는 이미 ${by}로 나뉘어 있습니다`, edited: false }
      : { outline: fresh(toTeam), change: `큰 갈래를 ${by}로 다시 나눴습니다`, edited: true }
  }
  // Longest first, so 「개발팀」 wins over a document whose name it contains.
  const named = (names: string[]): string | undefined =>
    [...names].sort((a, b) => b.length - a.length).find((name) => text.includes(name))
  const section = named(outline.sections.map((entry) => entry.name))
  if (/빼|삭제|지우|지워|없애|제외/.test(text)) {
    const doc = named(outline.sections.flatMap((entry) => entry.docs))
    if (doc) {
      return {
        outline: {
          ...outline,
          sections: outline.sections.map((entry) => ({
            ...entry,
            docs: entry.docs.filter((name) => name !== doc)
          }))
        },
        change: `「${doc}」 문서를 목차에서 뺐습니다`,
        edited: true
      }
    }
    if (section) {
      return {
        outline: {
          ...outline,
          sections: outline.sections.filter((entry) => entry.name !== section)
        },
        change: `「${section}」 갈래를 목차에서 뺐습니다`,
        edited: true
      }
    }
  } else if (/추가|넣|더해|만들/.test(text)) {
    const quoted = /[「"'“‘]([^」"'”’]+)[」"'”’]/.exec(text)?.[1]
    const plain =
      /^(?:.*?에(?:는)?\s+)?(.+?)\s*(?:문서|항목|갈래)?(?:을|를|도)?\s*(?:새로\s*)?(?:추가|넣|더해|만들)/.exec(
        text
      )?.[1]
    const name = (quoted ?? plain)?.trim()
    if (name && name !== section && !outline.sections.some((entry) => entry.name === name)) {
      if (/갈래/.test(text)) {
        return {
          outline: { ...outline, sections: [...outline.sections, { name, docs: [] }] },
          change: `「${name}」 갈래를 새로 만들었습니다`,
          edited: true
        }
      }
      const into =
        section ??
        outline.sections.find((entry) => entry.name === '공통')?.name ??
        outline.sections.at(-1)?.name
      const holder = outline.sections.find((entry) => entry.docs.includes(name))
      if (holder) {
        return {
          outline,
          change: `「${name}」 문서는 이미 「${holder.name}」 갈래에 있습니다`,
          edited: false
        }
      }
      return {
        outline: {
          ...outline,
          sections: outline.sections.map((entry) =>
            entry.name === into ? { ...entry, docs: [...entry.docs, name] } : entry
          )
        },
        change: `「${name}」 문서를 「${into}」 갈래에 넣었습니다`,
        edited: true
      }
    }
  }
  return {
    outline: { ...outline, asks: [...outline.asks, text] },
    change: '목차에 바로 넣을 수 없는 말이라 「정할 것」에 적었습니다',
    edited: true
  }
}

/** The outline after my answer and every line I wrote after its result, up to the line at `upTo`. */
export function wikiOutline(
  loop?: HomeTaskLoop,
  upTo = Number.POSITIVE_INFINITY
): { outline: WikiOutline; change: string | null; edited: boolean } {
  let outline = fresh(loop?.answer?.choiceId === 'b')
  let last: { change: string | null; edited: boolean } = { change: null, edited: false }
  for (const said of loop ? homeLoopFollowUps(loop) : []) {
    if (said.at > upTo) {
      break
    }
    const revised = wikiReviseLine(outline, said.text)
    outline = revised.outline
    last = revised
  }
  return { outline, ...last }
}

export function wikiMarkdown(outline: WikiOutline): string {
  const { lead, move } = wikiLead(outline)
  return [
    '# 사내 위키 목차안',
    '',
    lead,
    '',
    ...outline.sections.flatMap((section, index) => [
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
    ...outline.asks.map((ask) => `- ${ask}`),
    ''
  ].join('\n')
}

/** The outline as the chat lists it: one line per section. */
export function wikiSectionLines(outline: WikiOutline): string {
  return outline.sections
    .map((section, index) => `${index + 1}. ${section.name}: ${section.docs.join(', ')}`)
    .join('\n')
}
