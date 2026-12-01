import { describe, expect, it } from 'vitest'
import type { Translate } from '@/i18n/use-translate'
import { TASK_BODIES } from '../../../../main/inax/fake-inax-task-bodies.test-fixture'
import {
  homeTaskBodyFile,
  homeTaskBodyMarkdown,
  homeTaskBodyScript,
  readHomeTaskBody
} from './home-task-body-script'

const t: Translate = (_key, fallback) => fallback
// As real inAX renders a body back: one paragraph, a blank line between items, 완료 기준 and 참고 on one line.
const wiki = {
  title: '사내 위키 정리',
  body: '사내 위키 목차가 부서별로 제각각 늘어났습니다. 같은 내용이 두 곳에 있는 경우도 많습니다.\n\n- [x] 현행 목차 문제 정리 (깊이, 중복, 이름 불일치)\n\n- [ ] 새 목차안 작성 (대분류 6개 이내)\n\n- [ ] 이동 대상 문서 매핑표 작성\n\n완료 기준: 새 목차안이 협의에서 합의된 상태. 참고: 사내 위키 › 운영 › 목차 / 위키_목차_현황_1130.xlsx'
}
const training = { title: '사내 교육 일정 조율', body: TASK_BODIES['t-4'] }

describe('a task body as inAX renders it', () => {
  it('reads the background, the checklist, the done criterion and the references, joined or not', () => {
    expect(readHomeTaskBody(wiki.body)).toEqual({
      background: [
        '사내 위키 목차가 부서별로 제각각 늘어났습니다.',
        '같은 내용이 두 곳에 있는 경우도 많습니다.'
      ],
      checklist: [
        { text: '현행 목차 문제 정리 (깊이, 중복, 이름 불일치)', done: true },
        { text: '새 목차안 작성 (대분류 6개 이내)', done: false },
        { text: '이동 대상 문서 매핑표 작성', done: false }
      ],
      doneWhen: '새 목차안이 협의에서 합의된 상태.',
      references: ['사내 위키 › 운영 › 목차', '위키_목차_현황_1130.xlsx']
    })
    expect(readHomeTaskBody(undefined).checklist).toEqual([])
  })
})

describe('the script of a task with none of its own', () => {
  it('plans the open checklist items, asks which comes first, and names the file for the task', () => {
    const script = homeTaskBodyScript(t, wiki)
    expect(script.plan).toBe(
      '이렇게 진행하겠습니다.\n\n1. 새 목차안 작성 (대분류 6개 이내)\n2. 이동 대상 문서 매핑표 작성\n3. 「사내 위키 정리.md」로 정리해 업무 폴더에 저장'
    )
    expect(script.choices.map((choice) => choice.label)).toEqual([
      '새 목차안 작성',
      '이동 대상 문서 매핑표 작성'
    ])
    expect(homeTaskBodyFile('11/30 회의: 정리?')).toBe('11 30 회의  정리.md')
  })

  it('writes a file whose sections come from the body, in the order I chose', () => {
    const file = homeTaskBodyMarkdown(wiki, 'b')
    expect(file).toContain('## 1. 이동 대상 문서 매핑표 작성\n')
    expect(file).toContain('## 2. 새 목차안 작성\n\n- [ ] 지킬 것: 대분류 6개 이내\n')
    expect(file).toContain('## 끝난 항목\n\n- [x] 현행 목차 문제 정리 (깊이, 중복, 이름 불일치)\n')
    expect(file).toContain('## 완료 기준\n\n- [ ] 새 목차안이 협의에서 합의된 상태.\n')
    expect(file).toContain('- 위키_목차_현황_1130.xlsx')
    // Two items of one kind do not repeat their lines; an item's last word names its kind.
    expect(file.match(/초안을 쓰고/g)).toHaveLength(1)
    expect(homeTaskBodyMarkdown(training)).toContain(
      '## 3. 회의실 예약\n\n- [ ] 비어 있는 시간과 장소를 먼저 확인합니다.'
    )
  })

  it('gives two tasks different plans, questions, results and files, and no old generic line', () => {
    const a = homeTaskBodyScript(t, wiki, {
      startedAt: 0,
      said: [],
      answer: { choiceId: 'a', at: 1 }
    })
    const b = homeTaskBodyScript(t, training, {
      startedAt: 0,
      said: [],
      answer: { choiceId: 'a', at: 1 }
    })
    expect(a.plan).not.toBe(b.plan)
    expect(a.choices).not.toEqual(b.choices)
    expect(a.draft).not.toBe(b.draft)
    expect(homeTaskBodyMarkdown(wiki)).not.toBe(homeTaskBodyMarkdown(training))
    expect(b.draft).toContain('1. 강사 두 명의 가능한 날짜 취합\n2. 교육 일정 확정\n3. 회의실 예약')
    for (const text of [a.plan, a.draft, b.plan, b.draft, homeTaskBodyMarkdown(training)]) {
      expect(text).not.toMatch(/업무 설명과 붙은 자료|범위와 마감일|자료 확인, 초안 마무리/)
    }
  })

  it('with no body, comes from the title', () => {
    expect(homeTaskBodyScript(t, { title: '거래처 견적 비교' }).plan).toContain(
      '1. 거래처 견적 자료 취합\n2. 거래처 견적 비교 초안 작성\n3. 거래처 견적 검토 요청'
    )
  })
})
