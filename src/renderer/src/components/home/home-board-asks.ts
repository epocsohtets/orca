import type { Translate } from '@/i18n/use-translate'
import { homeTaskNeedsMe, type HomeTask } from './home-board'
import type { HomeDayEndCard } from './home-day-end'

export type HomeSampleAsk = {
  question: string
  choices: NonNullable<HomeTask['choices']>
  context?: string
  /** When it was asked, on the sample day's clock. */
  at: number
}

/** What the sample's agents asked of me, kept after I answer: the history of each task's item. */
export function homeSampleAsks(
  tasks: readonly HomeTask[],
  at: number
): Record<string, HomeSampleAsk> {
  return Object.fromEntries(
    tasks.flatMap((task) =>
      task.question && task.choices && !task.meetingId
        ? [[task.id, { question: task.question, choices: task.choices, at }]]
        : []
    )
  )
}

export const HOME_DAY_END_PASS_ID = 'day-end-pass'

/**
 * At day end, one row in 내 확인 필요, 오늘 업무 정리, like an invitation: not a 업무, so it counts 1 on tile, tab and
 * panel. It walks the day's records with no 업무, then each 업무 touched today with no other question open; those
 * 업무 stay in their status groups. Done, it leaves.
 */
export function withDayEndPass(
  t: Translate,
  tasks: readonly HomeTask[],
  dayEnd: readonly HomeDayEndCard[]
): HomeTask[] {
  const inPass = dayEnd.some((card) =>
    card.kind === 'records'
      ? true
      : card.kind === 'task' &&
        tasks.some((task) => task.id === card.id && !task.done && !homeTaskNeedsMe(task))
  )
  if (!inPass) {
    return [...tasks]
  }
  const pass: HomeTask = {
    id: HOME_DAY_END_PASS_ID,
    title: t('home.wrapUp.today', 'Today’s wrap-up'),
    due: 'today',
    dueLabel: t('home.task.today', 'Today'),
    done: false,
    who: 'waiting',
    whoLabel: t('home.task.requestWho', 'Needs me'),
    detail: '',
    pass: true
  }
  return [pass, ...tasks]
}
