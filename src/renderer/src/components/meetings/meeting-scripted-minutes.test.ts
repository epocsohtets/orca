import { describe, expect, it } from 'vitest'
import { sampleResult } from './meeting-sample-seed'
import { meetingAgendaLines, scriptedAskAnswers } from './meeting-scripted-minutes'

const base = { sample: 'generic' as const, hostId: 'me', attendeeIds: ['ann', 'bo'], startsAt: 0 }
const ops = sampleResult({
  ...base,
  id: 'm1',
  title: '주간 운영 점검',
  outline: '1. 지난주 배송 지연 건수\n2. 반품 처리 기간 줄이기\n3. 이번 주 입고 일정',
  materials: [{ kind: 'file', name: '주간 운영 지표.xlsx', size: 1 }]
})
const partner = sampleResult({
  ...base,
  id: 'm2',
  title: '신규 입점사 소개 미팅',
  outline: '- 입점사 소개와 주력 상품\n- 첫 달 노출 계획'
})
const everyLine = (result: typeof ops): string =>
  JSON.stringify([result.minutes, result.followUps.map((followUp) => followUp.text)])

describe('scripted minutes of a meeting', () => {
  it('come from the meeting’s own agenda: one topic, decision and follow-up per line', () => {
    expect(ops.minutes.topics.map((topic) => topic.title)).toEqual([
      '지난주 배송 지연 건수',
      '반품 처리 기간 줄이기',
      '이번 주 입고 일정'
    ])
    expect(ops.minutes.decisions.map((line) => line.text)).toEqual([
      '지난주 배송 지연 건수는 추이를 보고 다시 판단합니다.',
      '반품 처리 기간 줄이기는 작은 범위로 먼저 해 봅니다.',
      '이번 주 입고 일정은 날짜별 표로 다시 잡습니다.'
    ])
    expect(ops.followUps.map(({ text, suggestedOwnerId }) => [text, suggestedOwnerId])).toEqual([
      ['지난주 배송 지연 건수 추이 정리', 'me'],
      ['반품 처리 기간 줄이기 시범 범위 정리', 'ann'],
      ['이번 주 입고 일정 날짜별 표 작성', null]
    ])
    expect(ops.minutes.topics[0].points[0].text).toContain('주간 운영 지표.xlsx')
    const turns = new Set(ops.minutes.transcript.map((turn) => turn.id))
    const cited = [
      ...ops.minutes.decisions,
      ...ops.minutes.topics.flatMap((topic) => topic.points),
      ...ops.followUps
    ]
    expect(cited.every((line) => turns.has(line.turnId))).toBe(true)
  })

  it('count in the summary what the follow-up table holds: its rows, and the rows with an owner', () => {
    expect(ops.minutes.summary.at(-1)).toBe('후속 업무 3건 중 2건의 담당자를 정했습니다.')
    const two = sampleResult({ ...base, id: 'm4', title: '점검', outline: '1. 범위\n2. 일정' })
    expect(two.minutes.summary.at(-1)).toBe('후속 업무 2건을 정했습니다.')
  })

  it('share no sentence between two meetings, and never the old generic lines', () => {
    const texts = (result: typeof ops): string[] => [
      ...result.minutes.summary,
      ...result.minutes.decisions.map((line) => line.text),
      ...result.minutes.topics.flatMap((topic) => topic.points.map((point) => point.text)),
      ...result.minutes.transcript.map((turn) => turn.text),
      ...result.followUps.map((followUp) => followUp.text)
    ]
    expect(texts(ops).filter((text) => texts(partner).includes(text))).toEqual([])
    for (const result of [ops, partner]) {
      expect(everyLine(result)).not.toMatch(/한 장으로 정리해|필요한 자료를 모아/)
    }
  })

  it('with no agenda, come from the title', () => {
    const lines = meetingAgendaLines({ title: '사내 위키 목차 개편 협의', outline: ' \n' })
    expect(lines).toEqual([
      '사내 위키 목차 개편 범위',
      '사내 위키 목차 개편 추진 일정',
      '사내 위키 목차 개편 담당자'
    ])
    const result = sampleResult({ ...base, id: 'm3', title: '사내 위키 목차 개편 협의' })
    expect(result.followUps[0].text).toBe('사내 위키 목차 개편 범위 할 것과 미룰 것 목록 작성')
  })

  it('answer a question about one agenda line with that line’s decision', () => {
    const answers = scriptedAskAnswers(partner)
    expect(answers.find((answer) => answer.keywords.includes('노출'))?.answer).toBe(
      '첫 달 노출 계획은 작은 범위로 먼저 해 봅니다.'
    )
  })
})
