// The fake inAX's team: one organization as large as the owner's 「inAX TF」 (23 members, 185 조직과제, 2394
// 업무), in the shapes inAX classic 2.8.3 answers with (mako, 2026-11-29).

export const TEAM_ORG_ID = 'org-tf'
export const LEADER_ID = 'm-kbs'
export const TEAM_TASK_COUNT = 2394
export const LEADER_TASK_COUNT = 157

export const ORGANIZATIONS = [
  { id: 'org-sk', parentId: null, name: 'SK상품전략실', unitType: 'TEAM', active: true },
  {
    id: TEAM_ORG_ID,
    parentId: 'org-sk',
    name: 'SK상품전략실 inAX TF',
    unitType: 'TF',
    active: true
  },
  { id: 'org-fin', parentId: null, name: '재무팀', unitType: 'TEAM', active: true }
]

const NAMES = [
  '김병석',
  '마코',
  '이서준',
  '박지민',
  '최유진',
  '정하윤',
  '강도현',
  '조민서',
  '윤지호',
  '장수아',
  '임건우',
  '한예린',
  '오태윤',
  '서지안',
  '신우진',
  '권나연',
  '황시우',
  '안채원',
  '송민재',
  '류하은',
  '전승현',
  '홍다인',
  '고은호'
]
const POSITIONS = ['책임', '선임', 'PM', '매니저', null]

export type FakePerson = {
  id: string
  membershipId: string
  userId: string
  name: string
  avatarUrl: null
  organizationName: string
  hasAccount: boolean
  status: string
  type: string
  organizationId: string
  role: 'LEADER' | 'MEMBER'
  position: string | null
  primary: boolean
}

const memberId = (index: number): string =>
  index === 0 ? LEADER_ID : index === 1 ? 'm-me' : `m-tf-${index}`

export const TEAM_PEOPLE: FakePerson[] = [
  ...NAMES.map((name, index) => ({
    id: memberId(index),
    membershipId: memberId(index),
    userId: `u-${index}`,
    name,
    avatarUrl: null,
    organizationName: 'SK상품전략실 inAX TF',
    hasAccount: true,
    status: 'ACTIVE',
    type: 'EMPLOYEE',
    organizationId: TEAM_ORG_ID,
    role: index === 0 ? ('LEADER' as const) : ('MEMBER' as const),
    position: index === 0 ? 'CP' : POSITIONS[index % POSITIONS.length],
    // 김병석's primary organization is another one; mine is the TF.
    primary: index === 1
  })),
  {
    id: LEADER_ID,
    membershipId: LEADER_ID,
    userId: 'u-0',
    name: '김병석',
    avatarUrl: null,
    organizationName: 'SK상품전략실',
    hasAccount: true,
    status: 'ACTIVE',
    type: 'EMPLOYEE',
    organizationId: 'org-sk',
    role: 'LEADER',
    position: 'CP',
    primary: true
  },
  {
    id: 'm-me',
    membershipId: 'm-me',
    userId: 'u-1',
    name: '마코',
    avatarUrl: null,
    organizationName: '재무팀',
    hasAccount: true,
    status: 'ACTIVE',
    type: 'EMPLOYEE',
    organizationId: 'org-fin',
    role: 'MEMBER',
    position: null,
    primary: false
  }
]

const day = (offset: number): string =>
  new Date(Date.UTC(2026, 10, 29 + offset)).toISOString().slice(0, 10)

const ORG_TASK_TOPICS = [
  '폴라 개선 및 업무 에이전트 연동',
  '고객 온보딩 흐름 개편',
  '정산 자동화',
  '권한 관리 재설계',
  '모바일 알림 개선',
  '데이터 이관',
  '보안 점검 대응',
  '사내 교육 체계 정비',
  '검색 품질 개선',
  '회의록 자동화'
]

/** 185 조직과제: DONE 142, IN_PROGRESS 20, ON_HOLD 16, PENDING 7, as inAX TF has. */
export const TEAM_ORG_TASKS = Array.from({ length: 185 }, (_, i) => {
  const status = i < 20 ? 'IN_PROGRESS' : i < 36 ? 'ON_HOLD' : i < 43 ? 'PENDING' : 'DONE'
  const total = 3 + ((i * 7) % 14)
  const done = status === 'DONE' ? total : Math.floor((total * ((i * 13) % 90)) / 100)
  const inProgress = status === 'DONE' ? 0 : Math.min(total - done, 1 + (i % 4))
  // Three in-progress ones ran past their end: the ones behind.
  const end = status === 'DONE' ? -30 - i : i < 3 ? -5 - i * 4 : 10 + ((i * 11) % 90)
  return {
    id: `ot-${i + 1}`,
    title: `[${['기반 개발', '서비스', '운영'][i % 3]}] ${ORG_TASK_TOPICS[i % ORG_TASK_TOPICS.length]} ${Math.floor(i / 10) + 1}차`,
    status,
    periodStart: day(end - 90),
    periodEnd: day(end),
    organizationId: TEAM_ORG_ID,
    requesterId: LEADER_ID,
    parentId: null,
    visibility: 'ORGANIZATION',
    goalId: null,
    assigneeUserIds: [memberId(i % NAMES.length)],
    editableByMe: false,
    resultIndicatorCount: 0,
    representativeResultIndicator: null,
    progress: {
      basis: 'CONNECTED_WORK',
      doneCount: done,
      totalCount: total,
      percent: Math.round((done / total) * 100)
    },
    checklistProgress: null,
    connectedWorkStatusCounts: { total, pending: total - done - inProgress, inProgress, done },
    createdAt: `${day(end - 95)}T09:00:00`
  }
})

export type FakeTeamTask = {
  id: string
  title: string
  status: string
  dueDate: string | null
  createdAt: string
  updatedAt: string
  completedAt: string | null
  owner: { id: string; displayName: string; avatarUrl: null; thumbnailUrl: null }
  ownerId: string
  organizationId: string
  organizationName: string
  visibility: string
  shares: never[]
  sharedToMe: boolean
  requesterId: string
  requester: { id: string; displayName: string }
  transferred: boolean
  sourceTask: null
  labels: never[]
  matchSnippet: null
}

const TASK_TOPICS = ['주간 보고', '견적 비교', '계약 검토', '교육 자료', '고객 응대', '정산 확인']
const STATUS_CYCLE = [
  'DONE',
  'DONE',
  'DONE',
  'DONE',
  'DONE',
  'DONE',
  'IN_PROGRESS',
  'PENDING',
  'BACKLOG',
  'ON_HOLD'
]

/** 2394 업무 of the TF's members: 157 for the leader, the rest spread over the other 22. */
export const TEAM_TASKS: FakeTeamTask[] = (() => {
  const others = TEAM_TASK_COUNT - LEADER_TASK_COUNT
  const per = NAMES.map((_, index) =>
    index === 0 ? LEADER_TASK_COUNT : Math.floor(others / 22) + (index - 1 < others % 22 ? 1 : 0)
  )
  return per.flatMap((count, member) =>
    Array.from({ length: count }, (_, i) => {
      const status = STATUS_CYCLE[(i + member) % STATUS_CYCLE.length]
      // Two members run late: their open 업무 fall due before today.
      const late = member === 4 ? -30 : member === 9 ? -12 : 0
      const due = i % 5 === 4 ? null : day(((i * 7 + member * 3) % 50) - 3 + late)
      const owner = NAMES[member]
      return {
        id: `tt-${member}-${i}`,
        title: `${TASK_TOPICS[i % TASK_TOPICS.length]} ${i + 1}차`,
        status,
        dueDate: due,
        createdAt: `${day(-60 + (i % 50))}T09:00:00`,
        updatedAt: `${day(-(i % 40))}T10:00:00`,
        completedAt: status === 'DONE' ? `${day(-(i % 40))}T10:00:00` : null,
        owner: { id: memberId(member), displayName: owner, avatarUrl: null, thumbnailUrl: null },
        ownerId: memberId(member),
        organizationId: TEAM_ORG_ID,
        organizationName: 'SK상품전략실 inAX TF',
        visibility: 'PUBLIC',
        shares: [],
        sharedToMe: false,
        requesterId: LEADER_ID,
        requester: { id: LEADER_ID, displayName: '김병석' },
        transferred: false,
        sourceTask: null,
        labels: [],
        matchSnippet: null
      }
    })
  )
})()

export const MEMBER_STATUS = {
  briefDate: '2026-11-26',
  members: NAMES.map((name, index) => ({
    userId: memberId(index),
    displayName: name,
    avatarUrl: null,
    thumbnailUrl: null,
    headlineLevel: index === 4 ? 'CONCERN' : index === 9 ? 'WATCH' : 'OK',
    summary:
      index === 4
        ? '마감이 지난 정산 확인 업무 세 건이 고객사 회신을 기다리며 멈춰 있어, 이번 주 안에 우선순위를 다시 정해야 합니다.'
        : index === 9
          ? '교육 자료 업무가 늘어 진행 중인 일이 평소보다 많습니다.'
          : '계획한 업무가 일정대로 진행되고 있습니다.'
  }))
}

export const STATUS_LABELS: Record<string, string> = {
  BACKLOG: '백로그',
  PENDING: '대기',
  IN_PROGRESS: '진행 중',
  DONE: '완료',
  ON_HOLD: '보류'
}

/** A comment on one of the leader's 업무, as the team view's panel reads it. */
export const TEAM_THREADS = {
  'tt-0-6': [
    {
      id: 'th-team-1',
      deletedAt: null,
      comments: [
        {
          id: 'c-team-1',
          userId: 'm-kbs',
          body: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: '이번 주 보고는 금요일 오전까지 올리겠습니다.',
                  styles: {}
                }
              ]
            }
          ],
          bodyText: '이번 주 보고는 금요일 오전까지 올리겠습니다.',
          createdAt: '2026-11-27T09:20:00'
        }
      ]
    }
  ]
}
