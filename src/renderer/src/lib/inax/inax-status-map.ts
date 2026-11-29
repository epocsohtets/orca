import type { Translate } from '@/i18n/use-translate'
import type { InaxStatus } from '@/components/home/home-task-loop'
import { inaxStatusLabels } from '@/components/home/home-task-loop-script'

/** inAX classic's task statuses in its own order (TaskStatus of @inax/task-mcp 0.3.0). */
export const INAX_CLASSIC_STATUSES = [
  'BACKLOG',
  'PENDING',
  'IN_PROGRESS',
  'DONE',
  'ON_HOLD'
] as const

/**
 * The one table between inAX and 업무. A status not here stays on the board under its own inAX name;
 * 검토 요청 has no inAX status, so a task cannot move there while it lives on inAX.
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

/** A board column for every inAX status, named as 업무 when mapped and as inAX names it when not. */
export function inaxBoardColumns(
  t: Translate,
  present: readonly string[]
): { id: string; label: string }[] {
  const labels = inaxStatusLabels(t)
  const own: Record<string, string> = {
    BACKLOG: t('inax.status.backlog', 'Backlog'),
    ON_HOLD: t('inax.status.onHold', 'On hold')
  }
  const known: readonly string[] = INAX_CLASSIC_STATUSES
  const unknown = present.filter((status) => !known.includes(status))
  return [...INAX_CLASSIC_STATUSES, ...new Set(unknown)].map((id) => {
    const mapped = workStatusOf(id)
    return { id, label: mapped ? labels[mapped] : (own[id] ?? id) }
  })
}
