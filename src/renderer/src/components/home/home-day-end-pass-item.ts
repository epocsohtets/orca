import type { HomeTask } from './home-board'
import { makeHomeItemEntry, type HomeItemEntryContext } from './home-task-item-entry'
import { taskItemUid, type HomeItemEntry } from './home-task-item-model'

/** 오늘 업무 정리's row: no ask of its own. Its questions are the records item's and its 업무' own, which the
 *  panel walks inside it. */
export function buildDayEndPassItems(
  ctx: HomeItemEntryContext,
  tasks: readonly HomeTask[]
): HomeItemEntry[] {
  return tasks.flatMap((task, index) =>
    task.pass
      ? [
          makeHomeItemEntry(ctx, taskItemUid(task.id), index + 1, task, [], null, {
            taskId: null,
            chat: { kind: 'home' },
            chatTitle: ctx.t('home.day.title', 'My day'),
            withDue: false
          })
        ]
      : []
  )
}
