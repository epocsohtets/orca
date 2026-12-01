// The fake inAX's seed beyond the hand-written tasks: the real list's shape at length, and what Home reads.

export type Task = {
  id: string
  title: string
  status: string
  dueDate: string | null
  updatedAt: string
  createdAt?: string
  /** The body as inAX renders it back: paragraphs joined, a blank line between checklist lines. */
  descriptionMarkdown?: string
  organizationTaskId?: string | null
  organizationTaskTitle?: string | null
  organizationTaskReferenceState?: string | null
  organizationTaskCreatedAt?: string | null
}

export const ORG_TASKS = [
  { id: 'org-1', title: '[기반 개발 협업] 폴라 개선 및 업무 에이전트 연동 준비' },
  { id: 'org-2', title: '재무 마감 자동화' },
  { id: 'org-3', title: '신규 서비스 출시 준비' }
]

export function linked(org: (typeof ORG_TASKS)[number]): Partial<Task> {
  return {
    organizationTaskId: org.id,
    organizationTaskTitle: org.title,
    organizationTaskReferenceState: 'ACCESSIBLE',
    organizationTaskCreatedAt: '2026-07-01T00:00:00'
  }
}

/** Tasks of the real list's shape and spread, to make the seed `count` long. */
export function bulkTasks(count: number): Task[] {
  const statuses = ['DONE', 'DONE', 'DONE', 'PENDING', 'IN_PROGRESS', 'BACKLOG', 'ON_HOLD']
  const topics = [
    '주간 보고',
    '견적 비교',
    '계약 검토',
    '교육 자료',
    '고객 응대',
    '정산 확인',
    '회의록 정리'
  ]
  return Array.from({ length: count }, (_, i) => {
    const away = (i * 7) % 45
    return {
      id: `t-bulk-${i}`,
      title: `${topics[i % topics.length]} ${i + 1}차`,
      status: statuses[i % statuses.length],
      dueDate:
        i % 3 === 0
          ? null
          : new Date(Date.UTC(2026, 10, 29 + away - 20)).toISOString().slice(0, 10),
      updatedAt: new Date(Date.UTC(2026, 10, 29) - i * 6 * 3_600_000).toISOString(),
      ...(i % 4 === 1 ? linked(ORG_TASKS[i % ORG_TASKS.length]) : {})
    }
  })
}

const FEED_CHANGES: Record<string, Record<string, unknown>[]> = {
  't-1': [
    {
      id: 'fc-1',
      field: 'STATUS',
      before: 'BACKLOG',
      after: 'PENDING',
      beforeLabel: '백로그',
      afterLabel: '대기',
      actorUserId: 'm-kim',
      actorName: '김하늘',
      via: 'web',
      createdAt: '2026-11-29T09:30:00'
    }
  ],
  't-2': [
    {
      id: 'fc-2',
      field: 'STATUS',
      before: 'PENDING',
      after: 'IN_PROGRESS',
      beforeLabel: '대기',
      afterLabel: '진행 중',
      actorUserId: 'm-me',
      actorName: '마코',
      via: 'web',
      createdAt: '2026-11-29T11:10:00'
    },
    {
      id: 'fc-3',
      field: 'DUE_DATE',
      before: '2026-11-30',
      after: '2026-12-02',
      beforeLabel: '11월 30일',
      afterLabel: '12월 2일',
      actorUserId: 'm-me',
      actorName: '마코',
      via: 'web',
      createdAt: '2026-11-28T12:00:00'
    }
  ]
}

// What Home reads besides tasks, in inAX's shapes: calendar times are UTC with no zone marker; field-changes and
// notifications are Seoul wall-clock with no zone marker.
export const FEED = {
  events: [
    {
      id: 'ev-1',
      title: '[시험] 주간 회의',
      startAt: '2026-11-29T05:00:00',
      endAt: '2026-11-29T05:30:00',
      allDay: false
    },
    {
      id: 'ev-2',
      title: '[시험] 고객사 통화',
      startAt: '2026-11-29T07:00:00',
      endAt: '2026-11-29T08:00:00',
      allDay: false
    },
    {
      id: 'ev-3',
      title: '[시험] 예산 검토',
      startAt: '2026-11-30T01:00:00',
      endAt: '2026-11-30T02:00:00',
      allDay: false
    },
    {
      id: 'ev-4',
      title: '[시험] 출시 점검',
      startAt: '2026-12-02T06:00:00',
      endAt: '2026-12-02T07:00:00',
      allDay: false
    }
  ],
  changes: FEED_CHANGES,
  notifications: [
    {
      id: 'n-1',
      type: 'TASK_ASSIGNED',
      title: '김하늘님이 업무를 배정했습니다',
      content: '고객 문의 답변 템플릿 정리',
      createdAt: '2026-11-29T09:31:00',
      readAt: null,
      status: 'UNREAD',
      referenceType: 'TASK',
      referenceId: 't-1'
    }
  ],
  polaThreads: [
    {
      id: 'pt-1',
      title: '정산 자료 양식 확인',
      taskId: 't-2',
      taskTitle: '12월 정산 자료 취합',
      activeStatus: null,
      awaitingUserQuestion: true,
      awaitingToolRequest: false,
      hasActiveDelegation: false,
      lastActiveAt: '2026-11-29T03:00:00',
      archivedAt: null
    },
    {
      id: 'pt-2',
      title: '거래처 메일 초안',
      taskId: null,
      taskTitle: null,
      activeStatus: 'RUNNING',
      awaitingUserQuestion: false,
      awaitingToolRequest: false,
      hasActiveDelegation: true,
      lastActiveAt: '2026-11-29T04:00:00',
      archivedAt: null
    },
    {
      id: 'pt-3',
      title: '지난주 회의 요약',
      taskId: null,
      taskTitle: null,
      activeStatus: null,
      awaitingUserQuestion: false,
      awaitingToolRequest: false,
      hasActiveDelegation: false,
      lastActiveAt: '2026-11-27T04:00:00',
      archivedAt: null
    },
    {
      id: 'pt-old',
      title: '보관한 대화',
      taskId: null,
      taskTitle: null,
      activeStatus: null,
      awaitingUserQuestion: false,
      awaitingToolRequest: false,
      hasActiveDelegation: false,
      lastActiveAt: '2026-10-01T04:00:00',
      archivedAt: '2026-10-02T00:00:00'
    }
  ]
}
