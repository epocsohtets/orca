import { describe, expect, it } from 'vitest'
import { wikiMarkdown, wikiOutline } from './home-task-demo-wiki'
import type { HomeTaskLoop } from './home-task-loop'
import { homeDemoStepText, homeDemoTaskKind, homeDemoTaskScript } from './home-task-demo-scripts'

const after = (lines: string[]): HomeTaskLoop => ({
  startedAt: 0,
  answer: { at: 1_000, choiceId: 'a' },
  said: lines.map((text, index) => ({ at: 10_000_000 + index, text }))
})
const names = (lines: string[]): string[] =>
  wikiOutline(after(lines)).outline.sections.map((section) => section.name)
const said = (lines: string[]): string | undefined =>
  wikiOutline(after(lines)).change?.('[목차안.md]')

describe('revising the demo wiki outline from my chat lines', () => {
  it('applies each line after the result in order, and the file holds every change', () => {
    const loop = after([
      '개발에 온콜 당번 문서 추가해줘',
      '코드 리뷰는 빼줘',
      '「고객 지원」 갈래를 새로 만들어줘',
      '문서마다 담당자 이름을 적어 주세요'
    ])
    const { outline, change } = wikiOutline(loop)
    const file = wikiMarkdown(outline)

    expect(outline.sections.find((section) => section.name === '개발')?.docs).toEqual([
      '저장소와 배포',
      '장애 대응',
      '온콜 당번'
    ])
    expect(outline.sections.at(-1)).toEqual({ name: '고객 지원', docs: [] })
    expect(change?.('[목차안.md]')).toBe('[목차안.md]의 「정할 것」에 넣었습니다')
    expect(file).toContain('## 6. 고객 지원')
    expect(file).toContain('- 문서마다 담당자 이름을 적어 주세요')
    expect(file).not.toContain('코드 리뷰')
    expect(
      wikiOutline({ ...loop, said: [{ at: 10_000_000, text: '팀별로 다시 나눠줘' }] }).outline
        .sections[0].name
    ).toBe('공통')
  })

  it('merges two chapters named by number or by name into one, keeping every item, and renumbers', () => {
    const merged = ['처음 오신 분', '일하는 방식', '개발과 제품', '운영']
    expect(names(['3장과 4장 합쳐줘'])).toEqual(merged)
    expect(names(['3장이랑 4장 합쳐'])).toEqual(merged)
    expect(names(['개발과 제품 합쳐줘'])).toEqual(merged)
    expect(names(['4장이랑 3장 합쳐줘'])).toEqual([
      '처음 오신 분',
      '일하는 방식',
      '제품과 개발',
      '운영'
    ])
    const { outline } = wikiOutline(after(['3장과 4장 합쳐줘']))
    expect(outline.sections[2].docs).toEqual([
      '저장소와 배포',
      '코드 리뷰',
      '장애 대응',
      '제품 소개',
      '출시 기록',
      '고객 문의 답변'
    ])
    expect(wikiMarkdown(outline)).toContain('## 3. 개발과 제품\n')
    expect(wikiMarkdown(outline)).toContain('## 4. 운영\n')
    expect(wikiMarkdown(outline)).not.toContain('3장과 4장')
    expect(wikiMarkdown(outline)).toContain('하는 일로 네 갈래로 나눴습니다.')
    expect(said(['3장과 4장 합쳐줘'])).toBe(
      '[목차안.md]에서 3장 「개발」과 4장 「제품」을 3장 「개발과 제품」으로 합쳤습니다'
    )
  })

  it('renames and moves a chapter', () => {
    expect(names(['3장 이름을 개발 문서로 바꿔줘'])[2]).toBe('개발 문서')
    expect(names(['3장 이름을 「협업」으로'])[2]).toBe('협업')
    expect(said(['3장 이름을 「협업」으로'])).toBe(
      '[목차안.md]에서 3장 「개발」의 이름을 「협업」으로 바꿨습니다'
    )
    expect(names(['5장을 2장 앞으로'])).toEqual([
      '처음 오신 분',
      '운영',
      '일하는 방식',
      '개발',
      '제품'
    ])
    expect(said(['5장을 2장 앞으로 옮겨줘'])).toBe(
      '[목차안.md]에서 5장 「운영」을 2장으로 옮겼습니다'
    )
    expect(names(['1장을 맨 뒤로'])).toEqual([
      '일하는 방식',
      '개발',
      '제품',
      '운영',
      '처음 오신 분'
    ])
  })
})

describe('a demo step that ran', () => {
  it('shows the words kept when it ran, not words this build would compute from the same loop', () => {
    const task = { title: '[시험] 사내 위키 목차 개편' }
    const fresh = after(['3장과 4장 합쳐줘'])
    const computed = homeDemoTaskScript(task, fresh)?.followUp?.(fresh.said[0])
    const kept: HomeTaskLoop = {
      ...fresh,
      work: { file: '/w/목차안.md', text: '목차안을 두었습니다(이전 판).' },
      said: [
        { ...fresh.said[0], work: { file: '/w/목차안.md', text: '「정할 것」에 넣었습니다.' } }
      ]
    }
    const script = homeDemoTaskScript(task, kept)

    expect(computed).toContain('합쳤습니다')
    expect(script?.draft).toBe('목차안을 두었습니다(이전 판).')
    expect(script?.followUp?.(kept.said[0])).toBe('「정할 것」에 넣었습니다.')
    expect(homeDemoStepText('wiki', { ...fresh, work: { file: '/w/목차안.md' } })).toContain(
      '[목차안.md](</w/목차안.md>)'
    )
  })
})

describe('which demo script a task title calls for', () => {
  it('is the same with or without the test prefix', () => {
    for (const prefix of ['', '[시험] ']) {
      expect(homeDemoTaskKind(`${prefix}사내 위키 목차 개편`)).toBe('wiki')
      expect(homeDemoTaskKind(`${prefix}11월 정산 자료 제출`)).toBe('settlement')
      expect(homeDemoTaskKind(`${prefix}11월 정산 자료 부탁드립니다`)).toBe('settlement')
      expect(homeDemoTaskKind(`${prefix}고객 문의 답변 템플릿 정리`)).toBeNull()
    }
  })
})
