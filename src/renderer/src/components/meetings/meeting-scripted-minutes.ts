import { addWorkingDays, dateKey } from './meeting-schedule'
import type { Meeting, MeetingAskAnswer, MeetingFollowUp, MeetingMinutes } from './meeting-types'

// shortcut: no recording is transcribed on this build, so the minutes are scripted from the meeting's own agenda,
// in Korean as the meetings are; replace with the transcript's minutes when a recording is real.

type ScriptedMeeting = Pick<Meeting, 'id' | 'hostId' | 'attendeeIds' | 'startsAt'> &
  Partial<Pick<Meeting, 'title' | 'outline' | 'materials'>>

/** A word with the particle its last Hangul syllable takes (은/는, 을/를). */
export function withParticle(word: string, closed: string, open: string): string {
  const last = [...word].toReversed().find((char) => char >= '가' && char <= '힣')
  return `${word}${last && (last.charCodeAt(0) - 0xac00) % 28 === 0 ? open : closed}`
}

const topic = (word: string): string => withParticle(word, '은', '는')

/** What a meeting of this kind of agenda line says, settles and leaves to do; `{a}` is the line as a topic. */
const KINDS: { match: RegExp; said: string; decision: string; todo: string }[] = [
  {
    match: /일정|날짜|시기|기한|마감|언제/,
    said: '{a} 지금 계획대로 가면 빠듯하다는 의견이 나왔습니다.',
    decision: '{a} 날짜별 표로 다시 잡습니다.',
    todo: '날짜별 표 작성'
  },
  {
    match: /견적|비용|예산|금액|단가|가격/,
    said: '{a} 항목마다 금액 차이가 커서 한 표에 놓고 봐야 한다는 의견이 나왔습니다.',
    decision: '{a} 항목별 비교표를 보고 정합니다.',
    todo: '항목별 비교표 작성'
  },
  {
    match: /건수|지표|결과|비율|현황|실적|수치|통계/,
    said: '{a} 지난 수치와 나란히 봐야 판단할 수 있다는 의견이 나왔습니다.',
    decision: '{a} 추이를 보고 다시 판단합니다.',
    todo: '추이 정리'
  },
  {
    match: /비교|시안|후보|\d안/,
    said: '{a} 기준을 먼저 정해야 한다는 의견이 나왔습니다.',
    decision: '{a} 기준 세 가지를 먼저 정합니다.',
    todo: '기준 정리'
  },
  {
    match: /담당|역할|분담|인원/,
    said: '{a} 맡을 사람이 겹치는 일이 있다는 의견이 나왔습니다.',
    decision: '{a} 일 하나에 담당자 한 사람씩 정합니다.',
    todo: '담당표 작성'
  },
  {
    match: /범위|대상|목표/,
    said: '{a} 한 번에 다 하기에는 크다는 의견이 나왔습니다.',
    decision: '{a} 이번 달에 할 것과 미룰 것으로 나눕니다.',
    todo: '할 것과 미룰 것 목록 작성'
  },
  {
    match: /계획|방안|줄이기|늘리기|개선|개편|바꿀|도입/,
    said: '{a} 작은 범위부터 해 봐야 한다는 의견이 나왔습니다.',
    decision: '{a} 작은 범위로 먼저 해 봅니다.',
    todo: '시범 범위 정리'
  }
]

/** For a line no kind fits, by its place in the agenda. */
const OTHER_KINDS: Omit<(typeof KINDS)[number], 'match'>[] = [
  {
    said: '{a} 현황을 한 장으로 먼저 봐야 한다는 의견이 나왔습니다.',
    decision: '{a} 현황을 정리한 뒤 다음 회의에서 정합니다.',
    todo: '현황 정리'
  },
  {
    said: '{a} 관련 팀 이야기를 먼저 들어야 한다는 의견이 나왔습니다.',
    decision: '{a} 관련 팀의 의견을 받은 뒤 정합니다.',
    todo: '관련 팀 의견 취합'
  },
  {
    said: '{a} 초안이 있어야 이야기할 수 있다는 의견이 나왔습니다.',
    decision: '{a} 초안을 보고 정합니다.',
    todo: '초안 작성'
  }
]

/** The agenda's lines without their numbers or bullets; with no agenda, three lines made from the title. */
export function meetingAgendaLines(target: Pick<ScriptedMeeting, 'title' | 'outline'>): string[] {
  const lines = (target.outline ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•·])\s*/, '').trim())
    .filter(Boolean)
  if (lines.length > 0) {
    return lines
  }
  const subject =
    (target.title ?? '').replace(/\s*(회의|미팅|협의|논의|리뷰|점검|킥오프)\s*$/, '').trim() ||
    '오늘 안건'
  return [`${subject} 범위`, `${subject} 추진 일정`, `${subject} 담당자`]
}

/** The minutes and follow-ups a simulated recording gives: one topic, decision and follow-up per agenda line. */
export function scriptedMeetingResult(target: ScriptedMeeting): {
  minutes: MeetingMinutes
  followUps: MeetingFollowUp[]
} {
  const people = [target.hostId, ...target.attendeeIds]
  const agenda = meetingAgendaLines(target)
  const material = target.materials?.[0]?.name
  const minutes: MeetingMinutes = {
    summary: [`${withParticle(agenda.join(', '), '을', '를')} 다뤘습니다.`, ''],
    decisions: [],
    topics: [],
    transcript: []
  }
  const followUps: MeetingFollowUp[] = []
  const say = (speakerId: string, text: string): string => {
    const id = `t${minutes.transcript.length + 1}`
    minutes.transcript.push({ id, at: 6 + minutes.transcript.length * 47, speakerId, text })
    return id
  }
  agenda.forEach((line, index) => {
    // 「지난 호 결과 (열어 본 비율, 구독 해지)」 is called 「지난 호 결과」.
    const name = line.replace(/\s*\(.*\)\s*$/, '') || line
    const kind =
      KINDS.find((entry) => entry.match.test(line)) ?? OTHER_KINDS[index % OTHER_KINDS.length]
    const fill = (text: string): string => text.replace('{a}', topic(name))
    const todo = `${name} ${kind.todo}`
    // The third thing to do is said without a name: the host gives it an owner at day end.
    const ownerId = index === 2 ? null : people[(index > 2 ? index - 1 : index) % people.length]
    const due = addWorkingDays(target.startsAt, 1 + (index % 3))
    const opened = say(
      target.hostId,
      `${index === 0 ? `${name}부터 보겠습니다.` : `다음은 ${name}입니다.`}${
        index === 0 && material ? ` 자료는 「${material}」 보시면 됩니다.` : ''
      }`
    )
    const said = say(
      people[(index + 1) % people.length],
      fill(kind.said)
        .replace('야 한다는 의견이 나왔습니다.', '야 합니다.')
        .replace('는 의견이 나왔습니다.', '고 봅니다.')
    )
    const decided = say(target.hostId, `그러면, ${fill(kind.decision)}`)
    const promised = say(
      ownerId ?? target.hostId,
      ownerId
        ? `${topic(todo)} 제가 ${new Date(due).getMonth() + 1}월 ${new Date(due).getDate()}일까지 하겠습니다.`
        : `${todo}, 맡을 분은 회의 뒤에 정하겠습니다.`
    )
    minutes.decisions.push({ text: fill(kind.decision), turnId: decided })
    minutes.topics.push({
      title: line,
      points: [
        ...(index === 0 && material
          ? [{ text: `자료 「${material}」 기준으로 논의했습니다.`, turnId: opened }]
          : []),
        { text: fill(kind.said), turnId: said }
      ]
    })
    followUps.push({
      id: `${target.id}-f${index + 1}`,
      text: todo,
      turnId: promised,
      suggestedOwnerId: ownerId,
      due: dateKey(due),
      taskId: null,
      declined: false
    })
  })
  // The numbers are the follow-up table's: its rows, and the rows with an owner, which are the tasks made.
  const owned = followUps.filter((followUp) => followUp.suggestedOwnerId).length
  minutes.summary[1] =
    owned === followUps.length
      ? `후속 업무 ${owned}건을 정했습니다.`
      : `후속 업무 ${followUps.length}건 중 ${owned}건의 담당자를 정했습니다.`
  return { minutes, followUps }
}

/** What the meeting agent can answer about scripted minutes: each decision by its agenda line's words, or all. */
export function scriptedAskAnswers(meeting: Pick<Meeting, 'minutes'>): MeetingAskAnswer[] {
  const decisions = meeting.minutes?.decisions ?? []
  return [
    ...decisions.map((decision, index) => ({
      keywords: (meeting.minutes?.topics[index]?.title ?? '')
        .split(/[\s,()]+/)
        .filter((word) => word.length > 1),
      answer: decision.text,
      turnId: decision.turnId
    })),
    ...(decisions[0]
      ? [
          {
            keywords: ['결정', '정했', '정한'],
            answer: decisions.map((decision) => decision.text).join(' '),
            turnId: decisions[0].turnId
          }
        ]
      : [])
  ]
}

/** The scripted words were all said inside the meeting: a short recording holds them closer together. */
export function fitTranscript(minutes: MeetingMinutes, seconds: number): MeetingMinutes {
  const fit = Math.min(1, seconds / (Math.max(...minutes.transcript.map((turn) => turn.at)) + 5))
  return {
    ...minutes,
    transcript: minutes.transcript.map((turn) => ({ ...turn, at: Math.round(turn.at * fit) }))
  }
}
