import type { HomeTaskLoop } from './home-task-loop'
import { homeLoopFollowUps } from './home-task-loop'

// shortcut: the demo wiki task reads my chat lines with a few Korean rules (regroup, merge, rename, move, remove, add); a line they do not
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

const COUNT_WORDS = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

export function wikiLead(outline: WikiOutline): { lead: string; move: string } {
  const count = COUNT_WORDS[outline.sections.length - 1] ?? String(outline.sections.length)
  return outline.byTeam
    ? {
        lead: `팀으로 ${count} 갈래로 나눴습니다.`,
        move: '여러 팀이 같이 보는 규칙(보안, 결재 순서)은 「공통」으로 올립니다.'
      }
    : {
        lead: `하는 일로 ${count} 갈래로 나눴습니다.`,
        move: '팀마다 따로 있는 온보딩 문서는 「처음 오신 분」 한 곳으로 모읍니다.'
      }
}

type Revised = { outline: WikiOutline; change: (file: string) => string; edited: boolean }

// The final consonant of a word's last syllable (0 for none), which picks 과/와, 을/를, 으로/로.
const coda = (word: string): number => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11_171 ? code % 28 : 0
}
const gwa = (word: string): string => (coda(word) ? '과' : '와')
const eul = (word: string): string => (coda(word) ? '을' : '를')
const euro = (word: string): string => (coda(word) && coda(word) !== 8 ? '으로' : '로')
const andName = (a: string, b: string): string => `${a}${gwa(a)} ${b}`

/** The sections a line names, in the order it names them: 「3장」 by number, or by a section's own name. */
function sectionRefs(outline: WikiOutline, text: string): number[] {
  const found: { at: number; index: number }[] = []
  let rest = text
  for (const match of text.matchAll(/(\d+)\s*(?:장|번째?\s*갈래|번)/g)) {
    const index = Number(match[1]) - 1
    if (index >= 0 && index < outline.sections.length) {
      found.push({ at: match.index, index })
    }
    rest =
      rest.slice(0, match.index) +
      ' '.repeat(match[0].length) +
      rest.slice(match.index + match[0].length)
  }
  // Longest first, so 「개발팀」 wins over 「개발」; a matched name is blanked so it is not read twice.
  const byLength = outline.sections
    .map((section, index) => ({ name: section.name, index }))
    .sort((a, b) => b.name.length - a.name.length)
  for (const { name, index } of byLength) {
    const at = rest.indexOf(name)
    if (at !== -1) {
      found.push({ at, index })
      rest = rest.slice(0, at) + ' '.repeat(name.length) + rest.slice(at + name.length)
    }
  }
  return found
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.index)
    .filter((index, position, all) => all.indexOf(index) === position)
}

const chapter = (outline: WikiOutline, index: number): string =>
  `${index + 1}장 「${outline.sections[index].name}」`
// 「3장 「개발」과 4장 「제품」을」: each particle follows the name inside its quotes.
const chapters = (outline: WikiOutline, refs: number[]): string =>
  refs
    .map((index, at) => {
      const name = outline.sections[index].name
      return `${chapter(outline, index)}${at < refs.length - 1 ? gwa(name) : eul(name)}`
    })
    .join(' ')

/** Merge, rename or move sections; null when the line asks none of these. */
function reviseSections(outline: WikiOutline, text: string): Revised | null {
  const refs = sectionRefs(outline, text)
  const { sections } = outline
  if (/합쳐|합치|합해|합하|묶어|병합|통합/.test(text) && refs.length >= 2) {
    const [first, ...others] = [...refs].sort((a, b) => a - b)
    const quoted = /[「"'“‘]([^」"'”’]+)[」"'”’]\s*(?:으로|로|이라고|라고)/.exec(text)?.[1]?.trim()
    const name = quoted ?? refs.map((index) => sections[index].name).reduce(andName)
    const merged = { name, docs: refs.flatMap((index) => sections[index].docs) }
    return {
      outline: {
        ...outline,
        sections: sections.flatMap((section, index) =>
          index === first ? [merged] : others.includes(index) ? [] : [section]
        )
      },
      change: (file) =>
        `${file}에서 ${chapters(outline, refs)} ${first + 1}장 「${name}」${euro(name)} 합쳤습니다`,
      edited: true
    }
  }
  const move =
    /(?:앞|뒤|다음)\s*(?:으로|에)|맨\s*(?:앞|뒤|처음|끝)|처음으로|마지막으로|끝으로/.exec(text)
  if (move && refs.length >= 1) {
    const from = refs[0]
    const toEnd = /맨\s*(?:뒤|끝)|마지막|끝으로/.test(move[0])
    const toStart = /맨\s*(?:앞|처음)|처음으로/.test(move[0])
    const target = refs[1]
    if (toStart || toEnd || target !== undefined) {
      const rest = sections.filter((_, index) => index !== from)
      const before = target === undefined ? 0 : rest.indexOf(sections[target])
      const at = toStart ? 0 : toEnd ? rest.length : /앞/.test(move[0]) ? before : before + 1
      const next = [...rest.slice(0, at), sections[from], ...rest.slice(at)]
      return {
        outline: { ...outline, sections: next },
        change: (file) =>
          `${file}에서 ${chapters(outline, [from])} ${next.indexOf(sections[from]) + 1}장으로 옮겼습니다`,
        edited: true
      }
    }
  }
  const to = String.raw`\s*(?:으로|로|이라고|라고)(?=\s|$|바꿔|바꾸|변경|고쳐|해)`
  const renamed =
    new RegExp(String.raw`(?:이름|제목)\s*(?:을|를|은|는)?\s*(.+?)${to}`).exec(text)?.[1] ??
    (/바꿔|바꾸|변경|고쳐/.test(text)
      ? new RegExp(String.raw`(?:을|를|은|는)\s+(.+?)${to}`).exec(text)?.[1]
      : undefined)
  if (renamed && refs.length >= 1) {
    const index = refs[0]
    const name = renamed.replace(/[「」"'“”‘’]/g, '').trim()
    if (name && !sections.some((section) => section.name === name)) {
      return {
        outline: {
          ...outline,
          sections: sections.map((section, at) => (at === index ? { ...section, name } : section))
        },
        change: (file) =>
          `${file}에서 ${chapter(outline, index)}의 이름을 「${name}」${euro(name)} 바꿨습니다`,
        edited: true
      }
    }
  }
  return null
}

/** What one chat line does to the outline, and the one line that says so around the file's link. */
export function wikiReviseLine(outline: WikiOutline, line: string): Revised {
  const text = line.trim()
  const toTeam = /팀별|팀\s*(?:으로|기준으로?)\s*(?:다시\s*)?(?:나누|나눠|묶)/.test(text)
  const toWork = /하는\s*일로|업무별|일별/.test(text)
  if (toTeam || toWork) {
    const by = toTeam ? '팀' : '하는 일'
    return toTeam === outline.byTeam
      ? {
          outline,
          change: (file) => `${file}의 큰 갈래는 이미 ${by}로 나뉘어 있습니다`,
          edited: false
        }
      : {
          outline: fresh(toTeam),
          change: (file) => `${file}의 큰 갈래를 ${by}로 다시 나눴습니다`,
          edited: true
        }
  }
  const revised = reviseSections(outline, text)
  if (revised) {
    return revised
  }
  // Longest first, so 「개발팀」 wins over a document whose name it contains.
  const named = (names: string[]): string | undefined =>
    [...names].sort((a, b) => b.length - a.length).find((name) => text.includes(name))
  const refs = sectionRefs(outline, text)
  const section = refs.length > 0 ? outline.sections[refs[0]].name : undefined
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
        change: (file) => `${file}에서 「${doc}」 문서를 뺐습니다`,
        edited: true
      }
    }
    if (section) {
      return {
        outline: {
          ...outline,
          sections: outline.sections.filter((entry) => entry.name !== section)
        },
        change: (file) => `${file}에서 「${section}」 갈래를 뺐습니다`,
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
          change: (file) => `${file}에 「${name}」 갈래를 새로 만들었습니다`,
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
          change: (file) => `${file}의 「${holder.name}」 갈래에 「${name}」 문서가 이미 있습니다`,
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
        change: (file) => `${file}의 「${into}」 갈래에 「${name}」 문서를 넣었습니다`,
        edited: true
      }
    }
  }
  return {
    outline: { ...outline, asks: [...outline.asks, text] },
    change: (file) => `${file}의 「정할 것」에 넣었습니다`,
    edited: true
  }
}

/** The outline after my answer and every line I wrote after its result, up to the line at `upTo`. */
export function wikiOutline(
  loop?: HomeTaskLoop,
  upTo = Number.POSITIVE_INFINITY
): { outline: WikiOutline; change: ((file: string) => string) | null; edited: boolean } {
  let outline = fresh(loop?.answer?.choiceId === 'b')
  let last: { change: ((file: string) => string) | null; edited: boolean } = {
    change: null,
    edited: false
  }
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
