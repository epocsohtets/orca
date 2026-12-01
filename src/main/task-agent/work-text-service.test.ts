import { describe, expect, it } from 'vitest'
import { TASK_BODIES } from '../inax/fake-inax-task-bodies.test-fixture'
import type { SettlementSummary } from '../../shared/task-agent/task-agent-types'
import type {
  MeetingBrief,
  MeetingMinutesText,
  TaskAgentBrief
} from '../../shared/task-agent/work-text-types'
import { readClaudeStreamLine, type ClaudeTextOutcome, type ClaudeTextRun } from './claude-text-run'
import { checkMeetingDiscussion } from './meeting-discussion-text'
import { checkMeetingMinutes, meetingMinutesPrompt } from './meeting-minutes-text'
import { checkMeetingReport, meetingReportPrompt } from './meeting-report-text'
import { checkTaskDocument } from './task-agent-text'
import { taskPlanPrompt } from './task-plan-text'
import { emptySection, gluedParticle, runCheckedJson } from './work-text-json'
import { calendarLines, withCalendarWeekdays } from './work-text-figures'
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
    // The task's inAX comments are decisions already made.
    expect(
      taskPlanPrompt(
        {
          ...WIKI,
          comments: [
            { author: '나', on: '11월 30일', text: '담당 구간 시작일이 12월 8일로 밀렸습니다' }
          ]
        },
        [],
        '목차안.md'
      )
    ).toContain('- 나 (11월 30일): 담당 구간 시작일이 12월 8일로 밀렸습니다')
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
    const twice = fakeRun([generic, saving, generic])
    expect(
      await writeWorkText(twice.run, { kind: 'taskPlan', brief: WIKI, fileName: '목차안.md' })
    ).toMatchObject({
      ok: false,
      error: { kind: 'invalid' }
    })
    // Asked again twice, with what was wrong each time; then it is a failure.
    expect(twice.prompts).toHaveLength(3)
    expect(twice.prompts[2]).toContain('파일을 어떻게 저장할지')
  })

  it('keeps the last answer without its fault when the fault can be taken out, and says which phrase failed when not', async () => {
    // The fake replies of this test, told apart by what they hold.
    const check = (json: unknown) => {
      const reply = JSON.stringify(json)
      return reply.includes('"good"')
        ? { value: 'good' }
        : { problem: 'bad', quote: '37%', ...(reply.includes('"fix"') ? { rescued: 'fixed' } : {}) }
    }
    const bad = { text: 'bad' }
    const kept = fakeRun([bad, bad, { ...bad, fix: 'yes' }])
    expect(await runCheckedJson(kept.run, { prompt: 'p', check })).toMatchObject({
      ok: true,
      value: 'fixed',
      usage: { calls: 3 }
    })
    expect(await runCheckedJson(fakeRun([bad, bad, bad]).run, { prompt: 'p', check })).toEqual({
      ok: false,
      error: { kind: 'invalid', message: 'bad', quote: '37%' }
    })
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
  const check = checkTaskDocument('목차안.md', { brief: WIKI, materials: [] })
  const document = `# 사내 위키 새 목차안\n\n## 대분류\n\n${'인사, 재무, 개발, 영업 자료, 고객 응대, 회의록으로 묶습니다. '.repeat(4)}`
  const message = '대분류 6개로 묶은 목차안을 「목차안.md」에 썼습니다.'
  // The body's three open lines, each answered for.
  const requirements = [
    { line: '새 목차안 작성 (대분류 6개 이내)', met: true, where: '대분류' },
    { line: '대분류마다 옮겨 올 기존 분류 표시', met: true, where: '대분류' },
    { line: '팀별 의견 수렴', met: true, where: '대분류' }
  ]

  it('has no empty section, names its file once in one line, and is changed by a revision', () => {
    expect(check({ document, message, requirements })).toHaveProperty('value')
    expect(
      check({ document: `${document}\n\n## 진행 순서\n\n## 끝난 항목\n`, message, requirements })
    ).toEqual({
      quote: '## 진행 순서',
      problem: '「## 진행 순서」 절에 내용이 없습니다. 내용을 쓰거나 절을 지웁니다'
    })
    expect(check({ document, message: '목차안을 썼습니다.', requirements })).toHaveProperty(
      'problem'
    )
    expect(
      checkTaskDocument('목차안.md', { brief: WIKI, materials: [], before: document })({
        document,
        message,
        requirements
      })
    ).toHaveProperty('problem')
  })

  it('answers for every open line of the body, and says in the document what it could not do', () => {
    const [first, second, third] = requirements
    expect(check({ document, message, requirements: [first, second] })).toEqual({
      quote: '팀별 의견 수렴',
      problem:
        'requirements 에 본문의 「팀별 의견 수렴」 줄이 없습니다. 그 요구를 문서와 대조합니다'
    })
    const unmet = [first, second, { ...third, met: false }]
    expect(check({ document, message, requirements: unmet })).toHaveProperty('problem')
    const said = `${document}\n\n## 확인이 필요한 것\n\n- 팀별 의견: 각 팀장에게 12월 4일까지 받습니다.\n`
    expect(check({ document: said, message, requirements: unmet })).toHaveProperty('value')
  })

  it('writes dates as people do, leaves no blank to fill in, and names no file it was not given', () => {
    const withLine = (line: string) =>
      check({ document: `${document}\n\n${line}\n`, message, requirements })
    const written = (result: ReturnType<typeof withLine>): string =>
      'value' in result ? result.value.document : ''
    // Put right here, not asked for again: the ISO form in a sentence, and a weekday the calendar does not give.
    expect(written(withLine('팀별 의견은 2026-12-04까지 받습니다.'))).toContain(
      '팀별 의견은 12월 4일까지 받습니다.'
    )
    expect(written(withLine('팀별 의견은 12월 4일(목)까지 받습니다.'))).toContain(
      '12월 4일(금)까지'
    )
    // In a table cell the ISO form stays.
    expect(
      withLine('| 분류 | 최근 수정일 |\n|---|---|\n| 임시 문서 | 2025-07-11 |')
    ).toHaveProperty('value')
    expect(withLine('담당은 ○○팀입니다.')).toHaveProperty('problem')
    expect(withLine('같은 폴더의 요약_집계.xlsx 는 받지 않아 대조하지 못했습니다.')).toHaveProperty(
      'problem'
    )
    // The body names this file, so the document may.
    expect(withLine('위키_목차_현황_1130.xlsx 의 14개 분류를 옮겼습니다.')).toHaveProperty('value')
  })

  it('says a date with the weekday the calendar gives it: the date wins', () => {
    // 2026-12-03 is a Thursday; January in a December text is the next year's.
    expect(withCalendarWeekdays('수요일 12월 3일까지 끝낼게요.', '2026-12-01')).toBe(
      '목요일 12월 3일까지 끝낼게요.'
    )
    const right = '12월 3일(목)과 12월 4일 금요일, 1월 4일(월)에 봅니다.'
    expect(withCalendarWeekdays(right, '2026-12-01')).toBe(right)
    expect(calendarLines('2026-12-01', 1, 3)).toBe(
      '11월 30일(월), 12월 1일(화), 12월 2일(수), 12월 3일(목), 12월 4일(금)'
    )
  })

  it('moves a sentence that states a figure no input holds under what must be confirmed', () => {
    const contract = {
      ...WIKI,
      body: '유지보수 계약 갱신안을 씁니다. 계약금액은 1,200만 원이고 선금은 10%입니다.'
    }
    const checkContract = checkTaskDocument('갱신안.md', { brief: contract, materials: [] })
    const body = `# 갱신안\n\n## 조건\n\n${'계약금액 1,200만 원은 그대로 둡니다. '.repeat(6)}`
    const invented = `${body}기존 계약의 연간 유지보수는 계약금액의 15%를 그대로 유지합니다.`
    const result = checkContract({
      document: invented,
      message: '갱신안을 「갱신안.md」에 썼습니다.',
      requirements: []
    })
    expect(result).toMatchObject({ quote: '15%' })
    const rescued = 'rescued' in result ? (result.rescued?.document ?? '') : ''
    expect(rescued).toContain(
      '## 확인이 필요한 것\n\n- 기존 계약의 연간 유지보수는 계약금액의 15%를 그대로 유지합니다.'
    )
    expect(rescued.split('15%')).toHaveLength(2)
    // A figure one step from the inputs (10% of 1,200) is the writer's arithmetic, not an invention.
    expect(
      checkContract({
        document: `${body}선금 120만 원을 먼저 냅니다.`,
        message: '갱신안을 「갱신안.md」에 썼습니다.',
        requirements: []
      })
    ).toHaveProperty('value')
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
    writeWorkText(fakeRun([{ text }, { text }, { text }]).run, {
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
    // A sentence under the list is set apart from its last item.
    expect(
      await write(`${files}\n- 교통비: 30건, 612,500원\n합계는 3,812,500원입니다.`)
    ).toMatchObject({
      value: { text: `${files}\n\n- 교통비: 30건, 612,500원\n\n합계는 3,812,500원입니다.` }
    })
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
    // A figure the sheet does not hold was made up; a deadline is not such a figure.
    expect(check(talk('정산 가이드와 임시 문서를 합치면 조회가 40% 늘어요.'))).toHaveProperty(
      'problem'
    )
    expect(check(talk('정산 가이드와 임시 문서는 12월 4일까지 제가 볼게요.'))).toHaveProperty(
      'value'
    )
    // The inputs of the meeting that failed on the real account: a number in a 조직과제 title, the sum of a
    // column, and a date with the wrong weekday. None of them stops the minutes now.
    const real = checkMeetingDiscussion(
      {
        ...meeting,
        mine: {
          personId: 'm-me',
          tasks: [
            {
              id: 't-1',
              title: '위키 정리',
              status: '진행 중',
              due: null,
              orgTask: '문서 20건 이관'
            }
          ]
        }
      },
      [
        {
          name: '위키_목차_현황_1130.xlsx',
          text: '[시트: 현황]\n대분류\t문서 수\t중복\n인사\t60\t5\n재무\t50\t4\n개발\t40\t2\n영업\t35\t2\n기타\t25\t1'
        }
      ]
    )
    const said = real(
      talk(
        '인사와 재무를 보면, 이관할 20건 말고도 전체 210건 가운데 중복이 14건이에요. 12월 4일 목요일까지 볼게요.'
      )
    )
    expect('value' in said ? said.value.transcript[0].text : said.problem).toBe(
      '인사와 재무를 보면, 이관할 20건 말고도 전체 210건 가운데 중복이 14건이에요. 12월 4일 금요일까지 볼게요.'
    )
    // A made-up figure names itself, and the discussion stands without the sentence that held it.
    const made = real(talk('인사와 재무부터 보죠. 조회가 73% 늘었어요.'))
    expect(made).toMatchObject({ quote: '73%' })
    expect('rescued' in made ? made.rescued?.transcript[0].text : '').toBe('인사와 재무부터 보죠.')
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
      followUps: [
        {
          title: '위키 대분류 6개 초안 작성',
          ownerId: null,
          due: '2026-12-04',
          turn: 3,
          taskId: null
        }
      ]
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
    // A date is put right, not asked for again: ISO in a sentence, and the weekday of a date.
    expect(
      check({ ...minutes, summary: [minutes.summary[0], '초안은 2026-12-04 목요일까지 씁니다.'] })
    ).toMatchObject({
      value: { summary: [minutes.summary[0], '초안은 12월 4일 금요일까지 씁니다.'] }
    })
  })

  it('asks for a line to be confirmed as a whole sentence, and keeps the minutes when a fragment stays', () => {
    const check = checkMeetingMinutes(meeting, 8)
    const withPoint = (text: string) =>
      check({
        summary: ['대분류 정리 방식을 협의했습니다.', '대분류를 6개로 줄이기로 했습니다.'],
        topics: [{ title: '이름 불일치', points: [{ text, turn: 1 }] }],
        decisions: [{ text: '대분류를 6개로 줄입니다.', turn: 2 }],
        followUps: [
          {
            title: '이름 불일치 항목 집계',
            ownerId: 'm-kim',
            due: '2026-12-04',
            turn: 3,
            taskId: null
          }
        ]
      })
    const fragment = '확인 필요: 이름 불일치가 어느 항목에서 몇 건인지, 김하늘'
    expect(withPoint(fragment)).toMatchObject({
      quote: fragment,
      rescued: { topics: [{ points: [{ text: fragment }] }] }
    })
    expect(
      withPoint('확인 필요: 김하늘 님이 이름이 어긋난 항목이 몇 건인지 셉니다.')
    ).toHaveProperty('value')
  })

  it('gives the meeting its task\u2019s comments and result document, and the report its dates in Korean and the task files', () => {
    const prompt = meetingMinutesPrompt(
      {
        ...meeting,
        task: {
          title: '사내 위키 목차 개편',
          body: '',
          comments: [
            {
              author: '김하늘',
              on: '11월 30일',
              text: "영업은 '제안'과 '가격'으로 나누는 안으로 가겠습니다"
            }
          ],
          document: {
            name: '목차안.md',
            text: '# 새 목차안\n\n대분류 6개: 인사, 재무, 개발, 제안, 가격, 회의록'
          }
        }
      },
      [],
      [{ speakerId: 'm-me', text: '시작하죠.' }]
    )
    expect(prompt).toContain(
      "- 김하늘 (11월 30일): 영업은 '제안'과 '가격'으로 나누는 안으로 가겠습니다"
    )
    expect(prompt).toContain('<그_업무의_결과_문서 이름="목차안.md">')
    expect(
      meetingReportPrompt('협의', '# 회의록', [
        { task: '사내 위키 목차 개편', files: ['목차안.md'] }
      ])
    ).toContain('- 사내 위키 목차 개편: 목차안.md')
    const report = checkMeetingReport({
      document: `# 협의 결과 보고 (초안)\n\n## 후속 업무\n\n| 업무 | 마감 |\n|---|---|\n| 목차 개편 | 2026-12-11 |\n\n${'대분류를 6개로 줄입니다. '.repeat(10)}`
    })
    expect('value' in report ? report.value.document : '').toContain('| 목차 개편 | 12월 11일 |')
    // A cell left empty is asked for again, and the report is kept if it stays.
    const blank = checkMeetingReport({
      document: `# 협의 결과 보고 (초안)\n\n| 정한 것 | 까닭 |\n|---|---|\n| 이름을 그대로 씁니다. | |\n\n${'대분류를 6개로 줄입니다. '.repeat(10)}`
    })
    expect(blank).toMatchObject({ quote: '| 이름을 그대로 씁니다. | |' })
    expect(blank).toHaveProperty('rescued')
  })

  it('takes a follow-up that is a task I already have as that task, never as a new one', () => {
    const mine = {
      personId: 'm-me',
      tasks: [{ id: 't-77', title: '12월 팀 휴가 일정 취합', status: '진행 중', due: null }]
    }
    const check = checkMeetingMinutes({ ...meeting, mine }, 8)
    const written = (followUp: { title: string; ownerId: string; taskId?: string }) =>
      check({
        summary: ['휴가 일정을 다뤘습니다.', '일정표를 모으기로 했습니다.'],
        topics: [{ title: '휴가 일정', points: [{ text: '일정표를 모읍니다.', turn: 1 }] }],
        decisions: [{ text: '일정표를 모읍니다.', turn: 2 }],
        followUps: [{ due: '2026-12-04', turn: 3, taskId: null, ...followUp }]
      })
    const followUp = (result: ReturnType<typeof written>) =>
      'value' in result ? result.value.followUps[0] : null
    // The same title is the same task, whether or not the writer said so.
    expect(followUp(written({ title: '12월 팀 휴가 일정 취합', ownerId: 'm-me' }))).toMatchObject({
      taskId: 't-77'
    })
    expect(
      followUp(written({ title: '휴가 일정표 취합', ownerId: 'm-me', taskId: 't-77' }))
    ).toMatchObject({ taskId: 't-77', title: '12월 팀 휴가 일정 취합' })
    // Another person's follow-up is never my task, and an id not in my list is no task.
    expect(
      followUp(written({ title: '12월 팀 휴가 일정 취합', ownerId: 'm-kim', taskId: 't-77' }))
    ).toMatchObject({ taskId: null })
    expect(
      followUp(written({ title: '회의실 예약', ownerId: 'm-me', taskId: 't-none' }))
    ).toMatchObject({ taskId: null })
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
