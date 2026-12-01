import type { Task } from './fake-inax-seed.test-fixture'

/** Bodies of hand-written tasks, in the shape real inAX answers with (verified on dv, 2026-12-01). */
export const TASK_BODIES: Record<string, string> = {
  't-1':
    '고객 문의 답변이 담당자마다 달라서 같은 질문에 다른 답이 나간다는 지적이 있었습니다. 지난달 문의 412건 중 절반이 배송과 환불 두 유형입니다.\n\n- [x] 지난달 문의 유형별 건수 집계\n\n- [ ] 상위 5개 유형의 답변 템플릿 작성 (유형마다 3문장 이내)\n\n- [ ] 환불 규정 문구 법무 검토\n\n- [ ] 고객지원팀에 템플릿 공유\n\n완료 기준: 상위 5개 유형의 템플릿이 헬프데스크에 등록된 상태. 참고: 헬프데스크 › 매크로 / 문의_유형_11월.xlsx',
  't-4':
    '신규 입사자 6명이 12월 둘째 주에 들어옵니다. 보안 교육과 사내 도구 교육을 같은 주에 끝내야 합니다.\n\n- [ ] 강사 두 명의 가능한 날짜 취합\n\n- [ ] 교육 일정 확정\n\n- [ ] 회의실 예약\n\n완료 기준: 두 교육의 날짜와 장소가 입사자에게 안내된 상태.',
  't-5': '협력사 세 곳의 계약이 12월 말에 끝납니다. 올해 단가 인상 요청이 한 곳에서 들어왔습니다.'
}

export function withBodies(tasks: Task[]): Task[] {
  return tasks.map((task) =>
    TASK_BODIES[task.id] ? { ...task, descriptionMarkdown: TASK_BODIES[task.id] } : task
  )
}
