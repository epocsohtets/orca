import { describe, expect, it } from 'vitest'
import { wikiMarkdown, wikiOutline } from './home-task-demo-wiki'
import type { HomeTaskLoop } from './home-task-loop'

describe('revising the demo wiki outline from my chat lines', () => {
  it('applies each line after the result in order, and the file holds every change', () => {
    const lines = [
      '개발에 온콜 당번 문서 추가해줘',
      '코드 리뷰는 빼줘',
      '「고객 지원」 갈래를 새로 만들어줘',
      '문서마다 담당자 이름을 적어 주세요'
    ]
    const loop: HomeTaskLoop = {
      startedAt: 0,
      answer: { at: 1_000, choiceId: 'a' },
      said: lines.map((text, index) => ({ at: 10_000_000 + index, text }))
    }

    const { outline, change } = wikiOutline(loop)
    const file = wikiMarkdown(outline)

    expect(outline.sections.find((section) => section.name === '개발')?.docs).toEqual([
      '저장소와 배포',
      '장애 대응',
      '온콜 당번'
    ])
    expect(outline.sections.at(-1)).toEqual({ name: '고객 지원', docs: [] })
    expect(change).toBe('목차에 바로 넣을 수 없는 말이라 「정할 것」에 적었습니다')
    expect(file).toContain('## 6. 고객 지원')
    expect(file).toContain('- 문서마다 담당자 이름을 적어 주세요')
    expect(file).not.toContain('코드 리뷰')
    expect(wikiOutline(loop, 10_000_000).change).toBe(
      '「온콜 당번」 문서를 「개발」 갈래에 넣었습니다'
    )
    expect(
      wikiOutline({ ...loop, said: [{ at: 10_000_000, text: '팀별로 다시 나눠줘' }] }).outline
        .sections[0].name
    ).toBe('공통')
  })
})
