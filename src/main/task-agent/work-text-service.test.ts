import { describe, expect, it } from 'vitest'
import { TASK_BODIES } from '../inax/fake-inax-task-bodies.test-fixture'
import type { SettlementSummary } from '../../shared/task-agent/task-agent-types'
import type {
  MeetingBrief,
  MeetingMinutesText,
  TaskAgentBrief
} from '../../shared/task-agent/work-text-types'
import { readClaudeStreamLine, type ClaudeTextOutcome, type ClaudeTextRun } from './claude-text-run'
import { checkMeetingDiscussion, checkMeetingMinutes } from './meeting-minutes-text'
import { checkTaskDocument, taskPlanPrompt } from './task-agent-text'
import { emptySection, gluedParticle } from './work-text-json'
import { writeWorkText } from './work-text-service'

const usage = { model: 'opus', ms: 10, inputTokens: 100, outputTokens: 20 }
/** A runner that answers with the given replies in turn and keeps the prompts it was sent. */
function fakeRun(replies: (object | ClaudeTextOutcome)[]): {
  run: ClaudeTextRun
  prompts: string[]
} {
  const prompts: string[] = []
  return {
    prompts,
    run: async ({ prompt }) => {
      prompts.push(prompt)
      const reply = replies[prompts.length - 1]
      return 'ok' in reply ? reply : { ok: true, text: JSON.stringify(reply), usage }
    }
  }
}

// As real inAX renders a body back: one paragraph, a blank line between items, 완료 기준 and 참고 on one line.
const WIKI: TaskAgentBrief = {
  title: '사내 위키 목차 개편',
  body: TASK_BODIES['t-10'],
  status: '대기',
  due: '2026-12-05',
  folder: null,
  chat: []
}
const PLAN = {
  steps: ['새 목차안 작성 (대분류 6개 이내)', '팀별 의견 수렴'],
  question: '담당 팀이 없는 「임시 문서」 분류는 새 목차에서 어떻게 할까요?',
  choices: [
    { label: '보관용 대분류로 옮김', recommended: true },
    { label: '삭제', recommended: false }
  ]
}

describe('a task agent’s plan', () => {
  it('is asked for with the body as inAX renders it, and comes back as checked JSON', async () => {
    const { run, prompts } = fakeRun([PLAN])
    const result = await writeWorkText(run, {
      kind: 'taskPlan',
      brief: WIKI,
      fileName: '목차안.md'
    })
    expect(result).toMatchObject({ ok: true, value: PLAN, usage: { calls: 1 } })
    expect(prompts[0]).toContain(
      '- [x] 현재 목차 현황 정리\n\n- [ ] 새 목차안 작성 (대분류 6개 이내)'
    )
    expect(prompts[0]).toContain('완료 기준: 새 목차안의 대분류가 6개 이내')
    expect(taskPlanPrompt({ ...WIKI, body: '' }, [], '목차안.md')).toContain('(본문 없음)')
  })

  it('is asked for once more with what was wrong, and never replaced by a text made here', async () => {
    const done = { ...PLAN, steps: ['현재 목차 현황 정리', '팀별 의견 수렴'] }
    const generic = { ...PLAN, question: '초안은 누가 읽게 쓸까요?' }
    const saving = { ...PLAN, question: '가격표는 v2 파일에 덮어쓸까요?' }
    const retried = fakeRun([done, PLAN])
    expect(
      await writeWorkText(retried.run, { kind: 'taskPlan', brief: WIKI, fileName: '목차안.md' })
    ).toMatchObject({
      ok: true,
      usage: { calls: 2, inputTokens: 200 }
    })
    expect(retried.prompts[1]).toContain('「현재 목차 현황 정리」는 이미 끝난 항목입니다')
    const twice = fakeRun([generic, saving])
    expect(
      await writeWorkText(twice.run, { kind: 'taskPlan', brief: WIKI, fileName: '목차안.md' })
    ).toMatchObject({
      ok: false,
      error: { kind: 'invalid' }
    })
    expect(twice.prompts).toHaveLength(2)
  })

  it('passes a failed call on as it is, with no second call', async () => {
    const signedOut: ClaudeTextOutcome = {
      ok: false,
      error: { kind: 'notSignedIn', message: 'Not logged in · Please run /login' }
    }
    const { run, prompts } = fakeRun([signedOut])
    expect(
      await writeWorkText(run, { kind: 'taskPlan', brief: WIKI, fileName: '목차안.md' })
    ).toEqual(signedOut)
    expect(prompts).toHaveLength(1)
  })
})

describe('a task agent’s result document', () => {
  const check = checkTaskDocument('목차안.md')
  const document = `# 사내 위키 새 목차안\n\n## 대분류\n\n${'인사, 재무, 개발, 영업 자료, 고객 응대, 회의록으로 묶습니다. '.repeat(4)}`
  const message = '대분류 6개로 묶은 목차안을 「목차안.md」에 썼습니다.'

  it('has no empty section, names its file once in one line, and is changed by a revision', () => {
    expect(check({ document, message })).toHaveProperty('value')
    expect(check({ document: `${document}\n\n## 진행 순서\n\n## 끝난 항목\n`, message })).toEqual({
      problem: '「## 진행 순서」 절에 내용이 없습니다. 내용을 쓰거나 절을 지웁니다'
    })
    expect(check({ document, message: '목차안을 썼습니다.' })).toHaveProperty('problem')
    expect(checkTaskDocument('목차안.md', document)({ document, message })).toHaveProperty(
      'problem'
    )
  })

  it('never keeps the two broken sentences of the template run', () => {
    expect(gluedParticle('…마감 업무를 확인합니다.는 날짜별 표로 다시 잡습니다.')).toBe(
      '확인합니다.는'
    )
    expect(gluedParticle('다음은 11월 정산 자료 제출 상태를 점검합니다.입니다.')).toBe(
      '점검합니다.입니다'
    )
    expect(gluedParticle('v1.2는 그대로 둡니다. 가격은 3.5% 올랐습니다.')).toBeNull()
    expect(emptySection('# 제목\n\n## 가\n\n내용\n\n### 나\n')).toBe('### 나')
    expect(emptySection('# 제목\n\n## 양식\n\n```markdown\n## 안건\n\n## 논의\n```\n')).toBeNull()
  })
})

describe('the settlement step’s explanation', () => {
  const summary: SettlementSummary = {
    sourceName: '11월 정산.xlsx',
    resultName: '11월 정산 정리.xlsx',
    resultPath: '/tasks/정산/11월 정산 정리.xlsx',
    rowCount: 42,
    total: 3_812_500,
    categories: [
      { name: '교통비', count: 30, sum: 612_500 },
      { name: '회식비', count: 12, sum: 3_200_000 }
    ],
    outliers: [
      {
        line: 17,
        date: '2026-11-03',
        category: '회식비',
        memo: '팀 워크숍',
        amount: 1_250_000,
        reason: '같은 분류 다른 줄 평균의 3배를 넘습니다'
      }
    ],
    ruleText: '같은 분류 다른 줄 평균의 3배 넘는 금액'
  }
  const write = (text: string) =>
    writeWorkText(fakeRun([{ text }, { text }]).run, {
      kind: 'settlementNote',
      title: '11월 정산 자료 정리',
      summary
    })
  const files = '11월 정산.xlsx 를 읽어 11월 정산 정리.xlsx 로 정리했습니다.'

  it('may hold only numbers the code computed, in any spelling of the same number', async () => {
    expect(
      await write(
        `${files} 42줄의 합계는 3,812,500원입니다. 11월 3일 「팀 워크숍」 1,250,000원이 이상값입니다.`
      )
    ).toMatchObject({ ok: true })
    // A sum the model made itself (612,500 + 1,250,000), a rounded amount, a share: each is a number of its own.
    for (const invented of ['1,862,500원', '125만 원', '전체의 84%']) {
      expect(await write(`${files} 합계는 3,812,500원이고 ${invented}입니다.`)).toMatchObject({
        ok: false,
        error: { kind: 'invalid' }
      })
    }
  })
})

describe('a meeting’s written minutes', () => {
  const meeting: MeetingBrief = {
    title: '사내 위키 목차 개편 협의',
    hostId: 'm-me',
    people: [
      { id: 'm-me', name: '마코', role: '기획팀' },
      { id: 'm-kim', name: '김하늘', role: '재무팀' }
    ],
    outline: '- 대분류를 몇 개로 줄일지',
    materials: [{ name: '위키_목차_현황_1130.xlsx' }],
    day: '2026-12-01'
  }
  const sheet = [
    { name: '위키_목차_현황_1130.xlsx', text: '대분류\t문서 수\n정산 가이드\t6\n임시 문서\t27' }
  ]
  const talk = (text: string) => ({
    transcript: Array.from({ length: 8 }, (_, index) => ({
      speakerId: index % 2 ? 'm-kim' : 'm-me',
      text: index === 0 ? text : '네, 그렇게 하죠.'
    }))
  })

  it('uses what the attached material holds, said by the people who were there', () => {
    const check = checkMeetingDiscussion(meeting, sheet)
    expect(check(talk('정산 가이드 6건과 임시 문서 27건부터 보죠.'))).toHaveProperty('value')
    expect(check(talk('목차를 줄여야 한다는 의견이 많습니다.'))).toHaveProperty('problem')
    const stranger = talk('정산 가이드와 임시 문서부터 보죠.')
    stranger.transcript[1].speakerId = 'm-nobody'
    expect(check(stranger)).toHaveProperty('problem')
  })

  it('has follow-ups a person would write as task titles, with an attendee or no one, and counts nothing', () => {
    const minutes: MeetingMinutesText = {
      summary: ['대분류 정리 방식을 협의했습니다.', '대분류를 6개로 줄이기로 했습니다.'],
      topics: [
        { title: '대분류 개수', points: [{ text: '6개로 줄이자는 의견이 나왔습니다.', turn: 1 }] }
      ],
      decisions: [{ text: '대분류를 6개로 줄입니다.', turn: 2 }],
      followUps: [{ title: '위키 대분류 6개 초안 작성', ownerId: null, due: '2026-12-04', turn: 3 }]
    }
    const check = checkMeetingMinutes(meeting, 8)
    const withFollowUp = (patch: Partial<MeetingMinutesText['followUps'][number]>) => ({
      ...minutes,
      followUps: [{ ...minutes.followUps[0], ...patch }]
    })
    expect(check(minutes)).toEqual({ value: minutes })
    // The template run's title, built from an agenda sentence.
    expect(
      check(withFollowUp({ title: '개편 일정과 담당을 정합니다. 날짜별 표 작성' }))
    ).toHaveProperty('problem')
    expect(check(withFollowUp({ ownerId: 'm-nobody' }))).toHaveProperty('problem')
    expect(check(withFollowUp({ due: '2026-11-30' }))).toHaveProperty('problem')
    expect(check(withFollowUp({ turn: 9 }))).toHaveProperty('problem')
    expect(
      check({ ...minutes, summary: [minutes.summary[0], '후속 업무 4건을 정했습니다.'] })
    ).toHaveProperty('problem')
  })
})

describe('the CLI’s stream', () => {
  const read = (lines: object[]) => {
    const state: { text: string; signedOut: boolean; outcome: ClaudeTextOutcome | null } = {
      text: '',
      signedOut: false,
      outcome: null
    }
    for (const line of lines) {
      readClaudeStreamLine(state, JSON.stringify(line), 0)
    }
    return state
  }

  it('gives the text as it arrives, then the result with its token use', () => {
    const delta = (text: string) => ({
      type: 'stream_event',
      event: { type: 'content_block_delta', delta: { type: 'text_delta', text } }
    })
    const state = read([delta('{"steps":'), delta('[]}')])
    expect(state).toMatchObject({ text: '{"steps":[]}', outcome: null })
    const done = read([
      {
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: '{}',
        usage: { input_tokens: 2, cache_creation_input_tokens: 999, output_tokens: 54 }
      }
    ])
    expect(done.outcome).toMatchObject({
      ok: true,
      text: '{}',
      usage: { inputTokens: 1001, outputTokens: 54 }
    })
  })

  it('reads a signed-out CLI as signed out, not as an answer', () => {
    const state = read([
      { type: 'assistant', error: 'authentication_failed' },
      {
        type: 'result',
        subtype: 'success',
        is_error: true,
        result: 'Not logged in · Please run /login'
      }
    ])
    expect(state.outcome).toEqual({
      ok: false,
      error: { kind: 'notSignedIn', message: 'Not logged in · Please run /login' }
    })
  })
})
