import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import type { InaxComment, InaxTask } from '../../../../shared/inax/inax-types'
import { inaxStatusFor, workStatusOf } from '@/lib/inax/inax-status-map'
import {
  addInaxComment,
  isInaxTask,
  moveInaxTask,
  refreshInaxConnection
} from '@/lib/inax/inax-store'
import { homeDroppedFields, type HomeBoardState, type HomeDue, type HomeTask } from './home-board'
import type { HomeTaskNote, HomeTaskRecord } from './home-task-loop'
import { useHomeBoardStore } from './home-board-store'
import { calendarDaysBetween } from './home-day'

function dueOf(
  t: Translate,
  intlLocale: string,
  dueDate: string | null,
  today: number
): { due: HomeDue; dueLabel: string; dueAt?: number } {
  if (!dueDate) {
    return { due: 'week', dueLabel: '' }
  }
  const [year, month, day] = dueDate.split('-').map(Number)
  const at = new Date(year, month - 1, day).getTime()
  const away = calendarDaysBetween(today, at)
  const due: HomeDue =
    away < 0 ? 'overdue' : away === 0 ? 'today' : away === 1 ? 'tomorrow' : 'week'
  const dueLabel =
    away === 0
      ? t('home.task.today', 'Today')
      : away === 1
        ? t('home.day.tomorrow', 'tomorrow')
        : uiDateTimeFormat({ month: 'short', day: 'numeric' }, intlLocale).format(at)
  return { due, dueLabel, dueAt: at }
}

/**
 * My inAX tasks as the board's tasks. inAX comments are the task's notes; a comment of mine that a note saved
 * here already shows (my own, or the agent's I confirmed at day end) is not listed twice.
 */
export function inaxHomeTasks(
  t: Translate,
  intlLocale: string,
  args: {
    tasks: readonly InaxTask[]
    comments: Record<string, InaxComment[]>
    board: HomeBoardState
    today: number
  }
): HomeTask[] {
  return args.tasks.map((task) => {
    const status = workStatusOf(task.status)
    const written = new Set(
      (args.board.inax[task.id]?.notes ?? []).flatMap((note) =>
        note.by === 'person' ? [] : [note.text]
      )
    )
    const notes: HomeTaskNote[] = (args.comments[task.id] ?? [])
      .filter((comment) => !(comment.mine && written.has(comment.text)))
      .map((comment) => ({
        id: `inax-comment:${comment.id}`,
        at: comment.createdAt ? Date.parse(comment.createdAt) : 0,
        text: comment.text,
        status: status ?? 'todo',
        by: comment.mine ? 'me' : 'person',
        ...(comment.mine ? {} : { author: comment.author || '?' }),
        statusChanged: false
      }))
    return {
      id: task.id,
      title: task.title,
      ...dueOf(t, intlLocale, task.dueDate, args.today),
      ...(task.organizationTask ? { orgTask: task.organizationTask.title } : {}),
      ...homeDroppedFields(args.board.dropped[task.id]),
      done: status === 'done',
      who: null,
      detail: '',
      status,
      inaxStatus: task.status,
      ...(task.description ? { body: task.description } : {}),
      ...(task.updatedAt ? { updatedAt: Date.parse(task.updatedAt) } : {}),
      ...(task.createdAt ? { createdAt: Date.parse(task.createdAt) } : {}),
      notes
    }
  })
}

function withoutStatus(record: HomeTaskRecord): HomeTaskRecord {
  const { status: _picked, ...rest } = record
  return rest
}

// What I give an inAX task anywhere in the app (its item, the day-end pass, handing it to an agent) goes to
// inAX: a status I pick is written at once, and a note I write is an Activity comment there.
useHomeBoardStore.subscribe((state, prev) => {
  for (const [taskId, record] of Object.entries(state.inax)) {
    if (!isInaxTask(taskId)) {
      continue
    }
    if (record.status !== undefined) {
      const picked = record.status
      // inAX's answer is the task's status from here on; the pick is only the request.
      useHomeBoardStore.setState((current) => ({
        inax: { ...current.inax, [taskId]: withoutStatus(current.inax[taskId] ?? record) }
      }))
      const target = inaxStatusFor(picked)
      if (target) {
        void moveInaxTask(taskId, target)
      } else {
        toast.error(
          translate(
            'inax.error.noReview',
            'inAX has no "Review requested" status. The task did not move.'
          )
        )
      }
    }
    const known = new Set((prev.inax[taskId]?.notes ?? []).map((note) => note.id))
    for (const note of record.notes) {
      if (!known.has(note.id)) {
        void addInaxComment(taskId, note.text)
      }
    }
  }
})

// Signed in before, my inAX tasks are on the board when the app opens.
if (typeof window !== 'undefined' && window.api?.inax) {
  void refreshInaxConnection()
}
