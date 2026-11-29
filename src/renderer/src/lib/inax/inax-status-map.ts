import type { Translate } from '@/i18n/use-translate'
import type { InaxStatus } from '@/components/home/home-task-loop'
import type { BotItemStatus } from '../../../../shared/bots/bot-items'
import { inaxStatusLabels, inaxStatusTo } from '@/components/home/home-task-loop-script'

/** inAX classic's task statuses in its own order (TaskStatus of @inax/task-mcp 0.3.0). */
export const INAX_CLASSIC_STATUSES = [
  'BACKLOG',
  'PENDING',
  'IN_PROGRESS',
  'DONE',
  'ON_HOLD'
] as const

/**
 * inAX status to the 업무 status the rest of Home (day-end, agents) reasons with. An inAX task shows and moves
 * by its own five statuses (owner, item 155); 검토 요청 has no inAX status.
 */
export const INAX_TO_WORK_STATUS: Readonly<Record<string, InaxStatus>> = {
  PENDING: 'todo',
  IN_PROGRESS: 'inProgress',
  DONE: 'done'
}

export function workStatusOf(inaxStatus: string): InaxStatus | undefined {
  return INAX_TO_WORK_STATUS[inaxStatus]
}

export function inaxStatusFor(status: InaxStatus): string | null {
  return Object.keys(INAX_TO_WORK_STATUS).find((key) => INAX_TO_WORK_STATUS[key] === status) ?? null
}

/** An inAX status by the word the board, the item panel and Home use (owner, item 155): PENDING is 할 일, not
 *  inAX's own 대기, which is the name of the item list's waiting group. */
export function inaxStatusName(t: Translate, status: string): string {
  const labels = inaxStatusLabels(t)
  const mapped = workStatusOf(status)
  return mapped
    ? labels[mapped]
    : status === 'BACKLOG'
      ? t('inax.status.backlog', 'Backlog')
      : status === 'ON_HOLD'
        ? t('inax.status.onHold', 'On hold')
        : status
}

/** "to <status>" for an inAX status, worded per status so Korean gets the right particle. */
export function inaxStatusToWords(t: Translate, status: string): string {
  const mapped = workStatusOf(status)
  return mapped
    ? inaxStatusTo(t)[mapped]
    : status === 'BACKLOG'
      ? t('inax.statusTo.backlog', 'to Backlog')
      : status === 'ON_HOLD'
        ? t('inax.statusTo.onHold', 'to On hold')
        : status
}

/** Which of Orca's item statuses an inAX status groups under and draws its icon with: 보류 waits, like 대기. */
export function inaxItemStatus(status: string): BotItemStatus {
  return status === 'IN_PROGRESS'
    ? 'working'
    : status === 'DONE'
      ? 'done'
      : status === 'ON_HOLD'
        ? 'waiting'
        : 'planned'
}

/** A board column for every inAX status, in inAX's order, and one for any status inAX adds later. */
export function inaxBoardColumns(
  t: Translate,
  present: readonly string[]
): { id: string; label: string }[] {
  const known: readonly string[] = INAX_CLASSIC_STATUSES
  const unknown = present.filter((status) => !known.includes(status))
  return [...INAX_CLASSIC_STATUSES, ...new Set(unknown)].map((id) => ({
    id,
    label: inaxStatusName(t, id)
  }))
}
