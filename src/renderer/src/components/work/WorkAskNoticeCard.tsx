import React, { useEffect } from 'react'
import { ListTodo, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppStore } from '@/store'
import { useHomeBoard } from '@/components/home/use-home-board'
import { taskIdOfWorkspace } from './work-task-workspace-owner'
import { isSeen, markSeen, useMeetings } from '@/components/meetings/meetings-store'
import {
  openInaxTask,
  useInaxSourceSelection
} from '@/components/task-page/inax/inax-source-selection'

const NOTICE_STAY_MS = 8_000

/** Brings an agent's question to me when I am somewhere else: the one notice a task sends during the day. */
export function WorkAskNoticeCard(): React.JSX.Element | null {
  const t = useTranslate()
  const { view, board } = useHomeBoard()
  const seen = useMeetings()
  const boardTaskId = useInaxSourceSelection((state) => state.taskId)
  const onBoard = useAppStore((state) => state.activeView === 'tasks')
  // The task whose workspace is in front: its question is already beside its conversation.
  const workspaceTaskId = useAppStore((state) =>
    state.activeView === 'terminal'
      ? taskIdOfWorkspace(board.loops, state.activeWorkspaceKey)
      : null
  )
  const openTaskId = onBoard ? boardTaskId : workspaceTaskId
  // Keyed by the conversation, so a task started again asks again.
  const keyOf = (taskId: string): string =>
    `notice:ask:${taskId}:${board.loops[taskId]?.startedAt ?? 0}`
  const task = view.tasks.find(
    (entry) =>
      entry.loop === 'question' && openTaskId !== entry.id && !isSeen(seen, keyOf(entry.id))
  )
  const key = task ? keyOf(task.id) : null
  // Shown once, then it folds into the panel's Needs me count: it never stays over the screen's content.
  useEffect(() => {
    if (!key) {
      return
    }
    const timer = window.setTimeout(() => markSeen([key]), NOTICE_STAY_MS)
    return () => window.clearTimeout(timer)
  }, [key])
  if (!task || !key) {
    return null
  }
  return (
    <div data-work-ask-notice={task.id}>
      <Card size="notice" role="complementary" aria-labelledby="work-ask-notice-heading">
        <div className="flex flex-col gap-2.5 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <ListTodo aria-hidden className="size-4 text-muted-foreground" />
              <h3 id="work-ask-notice-heading" className="text-sm font-semibold">
                {t('taskLoop.notice.title', 'Needs your answer')}
              </h3>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t('meetings.notice.dismiss', 'Dismiss')}
              onClick={() => markSeen([key])}
            >
              <X className="size-3.5" />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{task.title}</p>
          <div className="mt-0.5 flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                markSeen([key])
                openInaxTask(task.id)
              }}
            >
              {t('taskLoop.notice.open', 'Answer')}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
