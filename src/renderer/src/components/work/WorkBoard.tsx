import React, { useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  HOME_FOCUS_RING_CLASS,
  HOME_META_CLASS,
  HomeAvatar,
  homeAgentPicture,
  HomeChip,
  HomeProjectDot,
  useHomeChipWords
} from '@/components/home/HomeCard'
import type { HomeProjectId, HomeTask } from '@/components/home/home-board'
import type { HomeProject } from '@/components/home/home-board-mock'
import { INAX_STATUSES } from '@/components/home/home-task-loop'
import { inaxStatusLabels } from '@/components/home/home-task-loop-script'
import { workStatusOf } from '@/lib/inax/inax-status-map'
import { personName } from '@/components/meetings/meeting-people'

/**
 * The work board: a column per status, a card per task. The column is the task's status on inAX; a card I
 * move (by drag, or from its menu) is moved there at once. `readOnly` is a colleague looking at the same board.
 */
export function WorkBoard({
  tasks,
  projects,
  readOnly,
  openId,
  onOpen,
  onMove,
  onStart,
  agentOf,
  columns,
  folded
}: {
  tasks: readonly HomeTask[]
  projects: Record<HomeProjectId, HomeProject>
  readOnly: boolean
  openId: string | null
  onOpen: (taskId: string) => void
  /** A column id: the 업무 status, or inAX's own status for tasks read from inAX. */
  onMove: (taskId: string, column: string) => void
  onStart: (task: HomeTask) => void
  /** The agent on a task, by the name Home's agent list gives it. */
  agentOf: (task: HomeTask) => string | undefined
  /** inAX's statuses as columns; unset, a column per 업무 status. */
  columns?: readonly { id: string; label: string }[]
  /** Cards a column keeps behind its 「모두 보기 N」 until opened, such as inAX tasks done long ago. */
  folded?: ReadonlySet<string>
}): React.JSX.Element {
  const t = useTranslate()
  const chips = useHomeChipWords()
  const labels = inaxStatusLabels(t)
  const shown = columns ?? INAX_STATUSES.map((id) => ({ id, label: labels[id] }))
  const [dragOver, setDragOver] = useState<string | null>(null)
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const statusLabel = t('taskLoop.detail.status', 'Status')

  return (
    <div
      data-work-board=""
      className="scrollbar-sleek grid min-h-0 flex-1 auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto px-(--rail-page-gutter) pt-4 pb-6"
    >
      {shown.map(({ id: status, label }) => {
        const cards = tasks.filter((task) => (task.inaxStatus ?? task.status ?? 'todo') === status)
        const hidden = unfolded.has(status) ? [] : cards.filter((task) => folded?.has(task.id))
        const visible = hidden.length > 0 ? cards.filter((task) => !hidden.includes(task)) : cards
        return (
          <section
            key={status}
            aria-label={label}
            data-work-column={status}
            className={cn(
              'flex min-h-0 flex-col rounded-lg bg-muted/40',
              dragOver === status && 'ring-2 ring-ring/40'
            )}
            onDragOver={(event) => {
              if (!readOnly) {
                event.preventDefault()
                setDragOver(status)
              }
            }}
            onDragLeave={() => setDragOver((current) => (current === status ? null : current))}
            onDrop={(event) => {
              const taskId = event.dataTransfer.getData('text/plain')
              setDragOver(null)
              if (taskId && !readOnly) {
                onMove(taskId, status)
              }
            }}
          >
            <h2 className="flex shrink-0 items-center gap-2 px-3 pt-3 pb-2 text-xs font-medium text-foreground">
              {label}
              {/* Every card of the column, the folded ones too: the item panel's group says the same. */}
              <span className="text-muted-foreground tabular-nums">{cards.length}</span>
            </h2>
            <ul className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
              {visible.map((task) => {
                const mine = task.assignee === undefined
                return (
                  <li
                    key={task.id}
                    data-work-card={task.id}
                    draggable={!readOnly && mine}
                    onDragStart={(event) => event.dataTransfer.setData('text/plain', task.id)}
                    className={cn(
                      'group/work-card relative rounded-md border border-border bg-background shadow-xs',
                      openId === task.id && 'border-foreground/40'
                    )}
                  >
                    <div className="flex items-start">
                      <button
                        type="button"
                        className={cn(
                          HOME_FOCUS_RING_CLASS,
                          'flex min-w-0 flex-1 flex-col gap-1.5 rounded-md p-3 text-left'
                        )}
                        onClick={() => onOpen(task.id)}
                      >
                        <span className="text-[13px] font-medium break-keep wrap-break-word text-foreground">
                          {task.title}
                        </span>
                        {/* Each kind in its own shape and place: the state a chip, the agent on it an avatar
                            and its name, the project at the left of the last line, the date at its right. */}
                        {(task.who && !task.done) || agentOf(task) ? (
                          <span className="flex min-w-0 items-center gap-2">
                            {task.who && !task.done ? <HomeChip>{chips[task.who]}</HomeChip> : null}
                            {agentOf(task) ? (
                              <span
                                className={`flex min-w-0 items-center gap-1.5 ${HOME_META_CLASS}`}
                              >
                                <HomeAvatar
                                  name={agentOf(task) ?? ''}
                                  src={homeAgentPicture(t, agentOf(task) ?? '')}
                                />
                                <span className="truncate">{agentOf(task)}</span>
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        <span className="flex min-w-0 items-center justify-between gap-3">
                          {task.project ? (
                            <HomeProjectDot project={projects[task.project]} />
                          ) : task.orgTask ? (
                            <span
                              className={`min-w-0 break-keep wrap-break-word ${HOME_META_CLASS}`}
                            >
                              {task.orgTask}
                            </span>
                          ) : null}
                          <span
                            className={`ml-auto shrink-0 tabular-nums ${
                              task.due === 'overdue' && !task.done
                                ? 'text-xs text-destructive'
                                : HOME_META_CLASS
                            }`}
                          >
                            {task.dueLabel}
                          </span>
                        </span>
                        {task.assignee ? (
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <HomeAvatar name={personName(task.assignee)} />
                            {personName(task.assignee)}
                          </span>
                        ) : null}
                      </button>
                      {readOnly || !mine ? null : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost-muted"
                              size="icon-xs"
                              className="mt-2 mr-2 shrink-0"
                              aria-label={`${task.title} · ${statusLabel}`}
                              data-work-card-menu=""
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>{statusLabel}</DropdownMenuLabel>
                            <DropdownMenuRadioGroup
                              value={status}
                              onValueChange={(value) => {
                                if (value !== status) {
                                  onMove(task.id, value)
                                }
                              }}
                            >
                              {shown.map((column) => (
                                <DropdownMenuRadioItem key={column.id} value={column.id}>
                                  {column.label}
                                </DropdownMenuRadioItem>
                              ))}
                            </DropdownMenuRadioGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    {!readOnly &&
                    mine &&
                    task.status === 'todo' &&
                    // A task inAX keeps in a status 업무 has no name for (보류, 백로그) is not started from here.
                    (task.inaxStatus === undefined || workStatusOf(task.inaxStatus) === 'todo') &&
                    task.loop === undefined ? (
                      // On hover or focus only, over the card's last line: no empty slot under the card, nothing moves.
                      <div className="absolute right-2 bottom-2 rounded-md bg-background opacity-0 group-focus-within/work-card:opacity-100 group-hover/work-card:opacity-100 pointer-coarse:opacity-100">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          data-work-card-start=""
                          onClick={() => onStart(task)}
                        >
                          {t('taskLoop.detail.start', 'Start with an agent')}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                )
              })}
              {hidden.length > 0 ? (
                <li className="px-1">
                  <Button
                    type="button"
                    variant="link"
                    size="inlineText"
                    data-work-column-show-all=""
                    onClick={() => setUnfolded((current) => new Set(current).add(status))}
                  >
                    {t('work.board.showAll', 'Show all {{count}}', { count: hidden.length })}
                  </Button>
                </li>
              ) : null}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
