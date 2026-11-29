// Home's item panel groups 업무 by their own status: after 내 확인 필요, a group per status in the Work board's
// columns, 완료 folded (owner, item 156). A meeting's row is no 업무: it keeps Orca's group (Closed once answered).
import type { Translate } from '@/i18n/use-translate'
import { inaxBoardColumns } from '@/lib/inax/inax-status-map'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { inaxStatusOfItem, taskItemUid, type HomeItemEntry } from './home-task-item-model'
import { HOME_DAY_END_PASS_ID } from './home-board-asks'
import { INAX_STATUSES } from './home-task-loop'
import { inaxStatusLabels } from './home-task-loop-script'

export function homeItemGroups(
  t: Translate,
  entries: readonly HomeItemEntry[]
): {
  columns: { key: string; title: string; folded: boolean }[]
  keyOf: (item: BotItem) => string | null
  rank: (item: BotItem) => number
  pinned: (item: BotItem) => boolean
} {
  const tasks = entries.filter((entry) => entry.taskId)
  const inax = tasks.flatMap((entry) => (entry.inaxStatus ? [entry.inaxStatus] : []))
  const labels = inaxStatusLabels(t)
  const columns =
    inax.length > 0
      ? inaxBoardColumns(t, inax)
      : INAX_STATUSES.map((id) => ({ id, label: labels[id] }))
  const order = new Map(tasks.map((entry, index) => [entry.item.uid, index]))
  const keys = new Map(
    tasks.map((entry) => [
      entry.item.uid,
      entry.inaxStatus ?? (entry.own ? inaxStatusOfItem(entry.own) : null)
    ])
  )
  return {
    columns: columns.map(({ id, label }) => ({
      key: id,
      title: label,
      folded: id === 'done' || id === 'DONE'
    })),
    keyOf: (item) => keys.get(item.uid) ?? null,
    // The Work board's order: the board lists the tasks as Home builds them.
    rank: (item) => order.get(item.uid) ?? Infinity,
    // 오늘 업무 정리 leads 내 확인 필요, as on Home's tab (owner, item 156, drawing 가).
    pinned: (item) => item.uid === taskItemUid(HOME_DAY_END_PASS_ID)
  }
}
