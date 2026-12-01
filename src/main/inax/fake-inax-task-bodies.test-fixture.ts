import type { Task } from './fake-inax-seed.test-fixture'

/** Bodies of hand-written tasks, in the shape real inAX answers with (verified on dv, 2026-12-01). */
export const TASK_BODIES: Record<string, string> = {
  't-1':
    '고객 문의 답변이 담당자마다 달라서 같은 질문에 다른 답이 나간다는 지적이 있었습니다. 지난달 문의 412건 중 절반이 배송과 환불 두 유형입니다.\n\n- [x] 지난달 문의 유형별 건수 집계\n\n- [ ] 상위 5개 유형의 답변 템플릿 작성 (유형마다 3문장 이내)\n\n- [ ] 환불 규정 문구 법무 검토\n\n- [ ] 고객지원팀에 템플릿 공유\n\n완료 기준: 상위 5개 유형의 템플릿이 헬프데스크에 등록된 상태. 참고: 헬프데스크 › 매크로 / 문의_유형_11월.xlsx',
  't-4':
    '신규 입사자 6명이 12월 둘째 주에 들어옵니다. 보안 교육과 사내 도구 교육을 같은 주에 끝내야 합니다.\n\n- [ ] 강사 두 명의 가능한 날짜 취합\n\n- [ ] 교육 일정 확정\n\n- [ ] 회의실 예약\n\n완료 기준: 두 교육의 날짜와 장소가 입사자에게 안내된 상태.',
  't-5': '협력사 세 곳의 계약이 12월 말에 끝납니다. 올해 단가 인상 요청이 한 곳에서 들어왔습니다.',
  't-6':
    '한빛물류에 보낼 제안서의 가격표가 10월 단가 기준입니다. 12월 1일부터 단가가 바뀌어서 가격표를 새 단가로 고쳐야 합니다.\n\n- [x] 구매팀에서 12월 단가표 받기\n\n- [ ] 제안서 가격표의 단가를 12월 단가로 수정\n\n- [ ] 금액과 합계 다시 계산 (볼륨 할인 5% 유지)\n\n- [ ] 바뀐 품목을 영업팀장에게 공유\n\n완료 기준: 가격표의 모든 품목 단가가 12월 단가표와 같은 상태. 참고: 제안서_가격표_v2.csv / 12월_단가표.xlsx',
  't-7':
    '물류운영팀, 고객지원팀과 함께 하는 공유 과제 4건 가운데 일부가 밀렸습니다. 12월 첫 주 운영 회의 전에 일정표를 각 조직이 확인한 날짜로 맞춥니다.\n\n- [x] 각 조직 담당자에게 바뀐 마감일 확인\n\n- [ ] 일정표의 마감일을 확인한 날짜로 갱신\n\n- [ ] 밀린 과제마다 사유 한 줄 기입\n\n완료 기준: 일정표의 마감일이 담당자 확인 메모의 날짜와 모두 같은 상태. 참고: 공유과제_일정표.csv / 담당자_확인_메모.md',
  // Every item done: what is left is the done criterion itself.
  't-8':
    '기획팀, 개발팀, 영업팀이 회의록을 서로 다른 양식으로 써서 결정 사항을 찾기 어렵습니다. 한 템플릿으로 맞춥니다.\n\n- [x] 세 팀의 회의록 양식 수집\n\n- [x] 공통 항목과 팀별로 다른 항목 비교\n\n- [x] 통일 템플릿 초안 작성\n\n완료 기준: 세 팀이 다음 주 회의부터 같은 템플릿으로 회의록을 쓰는 상태. 참고: 팀별_양식_비교.md / 통일_템플릿_초안.md',
  // No checklist: the work is in the background alone.
  't-9':
    '11월 넷째 주에 한 고객 인터뷰 다섯 건에서 나온 요청과 불만을 후속 조치 항목으로 묶어, 어느 팀이 받을지 나눕니다. 급한 것과 다음 분기로 넘길 것도 가릅니다.',
  't-10':
    '사내 위키의 대분류가 14개로 늘어 문서를 찾기 어렵다는 의견이 많습니다. 목차를 다시 짭니다.\n\n- [x] 현재 목차 현황 정리\n\n- [ ] 새 목차안 작성 (대분류 6개 이내)\n\n- [ ] 대분류마다 옮겨 올 기존 분류 표시\n\n- [ ] 팀별 의견 수렴\n\n완료 기준: 새 목차안의 대분류가 6개 이내이고 기존 14개 분류가 모두 어느 대분류로 가는지 정해진 상태. 참고: 위키_목차_현황_1130.xlsx'
}

/**
 * More of the seed: the titles of the 2026-12-01 run on the real account (their bodies above have the shapes its
 * tasks have), and three tasks finished long ago.
 */
export function moreSeedTasks(day: (n: number) => string): Task[] {
  const old = [1, 2, 3].map((n) => ({
    id: `t-old-${n}`,
    title: `지난 분기 업무 ${n}`,
    status: 'DONE',
    dueDate: null,
    updatedAt: `2026-0${n}-15T02:00:00Z`
  }))
  const run = [
    '영업 제안서 가격표 수정',
    '협업조직 공유 과제 일정표 갱신',
    '회의록 템플릿 통일',
    '인터뷰 후속 조치 항목 분류',
    '사내 위키 목차 개편'
  ].map((title, index) => ({
    id: `t-${index + 6}`,
    title,
    status: 'PENDING',
    dueDate: index === 3 ? null : day(index + 1),
    updatedAt: `2026-11-30T0${index + 1}:00:00Z`
  }))
  return [...run, ...old]
}

const said = (id: string, userId: string, text: string, createdAt: string) => ({
  id,
  userId,
  body: [{ type: 'paragraph', content: [{ type: 'text', text, styles: {} }] }],
  bodyText: text,
  createdAt
})

/** Comments that decide what the body leaves open: the task's agent must read them, and never ask what they answer. */
export const DECIDING_THREADS = {
  't-10': [
    {
      id: 'th-wiki',
      deletedAt: null,
      comments: [
        said(
          'c-w1',
          'm-kim',
          '재무 쪽은 비용 처리와 정산 가이드를 하나로 합쳐도 됩니다.',
          '2026-11-28T15:00:00'
        ),
        said(
          'c-w2',
          'm-me',
          "영업은 '제안'과 '가격'으로 나누는 안으로 가겠습니다",
          '2026-11-30T10:20:00'
        )
      ]
    }
  ],
  't-7': [
    {
      id: 'th-schedule',
      deletedAt: null,
      comments: [
        said('c-s1', 'm-kim', '담당 구간 시작일이 12월 8일로 밀렸습니다', '2026-11-30T17:40:00')
      ]
    }
  ]
}

export function withBodies(tasks: Task[]): Task[] {
  return tasks.map((task) =>
    TASK_BODIES[task.id] ? { ...task, descriptionMarkdown: TASK_BODIES[task.id] } : task
  )
}
