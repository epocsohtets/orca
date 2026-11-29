// One 업무 item from its events and its open ask, in the shape a bot host lists it.
import type { Translate } from '@/i18n/use-translate'
import {
  botItemAskText,
  botItemQuestionShape,
  type BotItemAsk
} from '../../../../shared/bots/bot-item-ask'
import type { BotItemActor, BotItemStatus } from '../../../../shared/bots/bot-items'
import { homeTaskNeedsMe, type HomeTask } from './home-board'
import type { HomeDayEndCard } from './home-day-end'
import { INAX_STATUSES, type InaxStatus } from './home-task-loop'
import { inaxStatusLabels } from './home-task-loop-script'
import {
  INAX_CLASSIC_STATUSES,
  inaxItemStatus,
  inaxStatusFor,
  inaxStatusName,
  workStatusOf
} from '@/lib/inax/inax-status-map'
import {
  BOT_STATUS,
  HOME_TASKS_BOT_ID,
  INAX_PERSON,
  ME,
  askData,
  withIds,
  type Draft,
  type HomeItemAnswer,
  type HomeItemEntry,
  type HomeSentComment,
  type HomeStatusChoice
} from './home-task-item-model'

export type HomeItemEntryContext = {
  t: Translate
  agentName: string
  /** The name of the agent on a task, as Home's agent list calls it: one name for one agent everywhere. */
  agentOf: (taskId: string) => string
  snoozed: ReadonlyMap<string, number>
  now: number
}

export function makeHomeItemEntry(
  ctx: HomeItemEntryContext,
  uid: string,
  number: number,
  task: Pick<HomeTask, 'title' | 'detail' | 'dueLabel' | 'due' | 'done'> & {
    status?: InaxStatus
    inaxStatus?: string
    who?: HomeTask['who']
    whoLabel?: string
    waitLabel?: string
    waitAt?: number
    updatedAt?: number
    orgTask?: string
  },
  drafts: Draft[],
  open: { ask: BotItemAsk; at: number; answer: HomeItemAnswer } | null,
  rest: Pick<HomeItemEntry, 'taskId' | 'chat'> & {
    chatTitle: string
    withDue: boolean
    /** Who asks, when not the task agent: a person, or the meeting agent. */
    asker?: string
  }
): HomeItemEntry {
  const { t, agentName, now } = ctx
  const bot: BotItemActor = {
    kind: 'bot',
    botId: HOME_TASKS_BOT_ID,
    chatId: 'agent'
  }
  const labels = inaxStatusLabels(t)
  const asker: BotItemActor = rest.asker
    ? { kind: 'bot', botId: `asker:${rest.asker}`, chatId: uid }
    : bot
  if (open) {
    drafts.push(
      { kind: 'commented', actor: asker, data: askData(open.ask), at: open.at },
      {
        kind: 'status',
        actor: asker,
        data: { from: null, to: 'needs_you' },
        at: open.at
      }
    )
  }
  // Only asks I saw: one a later ask took the place of before I answered it is not part of the history.
  const events = withIds(drafts).filter((event, index, all) => {
    if (event.kind !== 'commented' || !event.data.ask) {
      return true
    }
    const next = all
      .slice(index + 1)
      .find(
        (later) => later.actor.kind === 'owner' || (later.kind === 'commented' && later.data.ask)
      )
    return !next || next.actor.kind === 'owner'
  })
  const askEvent = open
    ? events.findLast((event) => event.kind === 'commented' && event.data.ask === open.ask)
    : undefined
  const shape = askEvent ? botItemQuestionShape(askEvent.data) : null
  const ownStatus: BotItemStatus = task.inaxStatus
    ? inaxItemStatus(task.inaxStatus)
    : BOT_STATUS[task.status ?? 'todo']
  const status: BotItemStatus = task.done
    ? 'done'
    : homeTaskNeedsMe(task)
      ? 'needs_you'
      : task.who === 'agentWorking'
        ? 'working'
        : task.who === 'blocked'
          ? 'waiting'
          : ownStatus
  // An inAX task with nothing written here dates from inAX's last change, not from when it was read.
  const first = events[0]?.at ?? task.updatedAt ?? now
  // The day-end question asks about the day; it is not a change to the 업무, so the row keeps the 업무's age.
  const changed =
    open?.answer.kind === 'dayEnd' ? events.filter((event) => event.at !== open.at) : events
  const lastAt = Math.max(changed.at(-1)?.at ?? task.updatedAt ?? first, task.updatedAt ?? 0)
  const lastId = events.at(-1)?.id ?? 'e0'
  const others = events.findLast((event) => event.actor.kind !== 'owner')?.id ?? 'e0'
  const snoozedUntil = ctx.snoozed.get(uid) ?? null
  return {
    item: {
      uid,
      number,
      owner: { botId: HOME_TASKS_BOT_ID, name: rest.taskId ? ctx.agentOf(rest.taskId) : agentName },
      title: task.title,
      description: task.detail || null,
      doneMeans: null,
      status,
      chat: { id: uid, kind: 'chat', title: rest.chatTitle },
      madeBy: rest.asker ? { botId: `asker:${rest.asker}`, name: rest.asker, chatId: uid } : null,
      question:
        askEvent && shape && open
          ? {
              eventId: askEvent.id,
              text: botItemAskText(open.ask),
              gist: open.ask.context?.split('\n')[0] ?? open.ask.questions[0].prompt,
              decisions: shape.decisions
            }
          : null,
      ...(askEvent ? { waitingAsk: askEvent.id } : {}),
      closeNote: null,
      wait:
        status === 'waiting'
          ? {
              text:
                task.who === 'blocked'
                  ? (task.waitLabel ?? task.whoLabel ?? labels.review)
                  : labels.review,
              at: task.waitAt ?? lastAt
            }
          : null,
      links: [],
      version: events.length,
      lastEventId: lastId,
      othersLastEventId: others,
      snoozedUntil: snoozedUntil !== null && snoozedUntil > now ? snoozedUntil : null,
      lastActivityAt: lastAt,
      createdAt: first,
      updatedAt: lastAt,
      closedAt: status === 'done' ? lastAt : null,
      ...(task.orgTask ? { context: task.orgTask } : {}),
      ...(rest.taskId ? {} : { untracked: true as const }),
      ...(rest.withDue && task.dueLabel
        ? {
            due: {
              label:
                task.due === 'overdue' || rest.chat.kind === 'meeting'
                  ? task.dueLabel
                  : `${t('taskLoop.detail.due', 'Due')} ${task.dueLabel}`,
              late: task.due === 'overdue' && !task.done
            }
          }
        : {})
    },
    events,
    ask: askEvent && shape && open ? { eventId: askEvent.id, shape, answer: open.answer } : null,
    taskId: rest.taskId,
    ...(rest.taskId ? { own: task.done ? 'done' : ownStatus } : {}),
    ...(task.inaxStatus ? { inaxStatus: task.inaxStatus } : {}),
    ...(task.who === 'agentWorking' && !task.done ? { agentWorking: true as const } : {}),
    chat: rest.chat
  }
}

/** The statuses a task is asked by: inAX's five for an inAX task, never 검토 요청 (owner, item 155); 업무's four
 *  for a sample task. */
export function homeStatusChoices(
  t: Translate,
  task: Pick<HomeTask, 'inaxStatus'>
): HomeStatusChoice[] {
  if (!task.inaxStatus) {
    const labels = inaxStatusLabels(t)
    return INAX_STATUSES.map((key) => ({ key, label: labels[key], work: key }))
  }
  return INAX_CLASSIC_STATUSES.map((key) => ({
    key,
    label: inaxStatusName(t, key),
    work: workStatusOf(key) ?? null
  }))
}

/** What answering a task's day-end question does, by the statuses it was asked with. */
export function homeDayEndAnswer(
  t: Translate,
  card: Extract<HomeDayEndCard, { kind: 'task' }>
): HomeItemAnswer {
  return {
    kind: 'dayEnd',
    card,
    choices: homeStatusChoices(t, card.task),
    current: card.task.inaxStatus ?? card.task.status ?? 'todo'
  }
}

/** The day-end question: the question, the agent's note under it as its evidence, then the statuses. */
export function homeDayEndAsk(
  t: Translate,
  task: Pick<HomeTask, 'inaxStatus' | 'status'>,
  note: string | null,
  proposed: InaxStatus | null
): BotItemAsk {
  const choices = homeStatusChoices(t, task)
  // With nothing proposed, the status the task has now is the marked one: five equal chips hid where it stands.
  const key = proposed
    ? task.inaxStatus
      ? inaxStatusFor(proposed)
      : proposed
    : (task.inaxStatus ?? task.status ?? null)
  const recommended = choices.findIndex((choice) => choice.key === key)
  return {
    questions: [
      {
        prompt: [t('home.dayEnd.question', 'How far did this task get today?'), note]
          .filter(Boolean)
          .join('\n\n'),
        options: choices.map((choice) => ({ label: choice.label })),
        ...(recommended !== -1 ? { recommended } : {})
      }
    ]
  }
}

/**
 * My answer to an ask that is settled, as my own line under it (`answer`), or as the status I moved it to
 * (`to`). It carries the request id of the send this window made, so the item's view knows it arrived.
 */
export function homeAnsweredLine(
  sent: HomeSentComment | undefined,
  words: string,
  at: number,
  to?: InaxStatus
): Draft {
  return {
    kind: 'status',
    actor: ME,
    data: {
      ...(to ? { from: null, to: BOT_STATUS[to] } : { answer: sent?.text ?? words }),
      ...(sent?.requestId ? { requestId: sent.requestId } : {})
    },
    at: sent?.at ?? at
  }
}

/** Where a row's item belongs: its 업무, a meeting's question, or a Pola thread with no 업무 of mine. */
export function homeItemPlace(
  t: Translate,
  task: HomeTask,
  agentOf: (taskId: string) => string
): Parameters<typeof makeHomeItemEntry>[6] {
  if (task.notWork) {
    return {
      taskId: null,
      chat: { kind: 'home' },
      chatTitle: task.askedBy ?? task.title,
      withDue: false,
      asker: task.askedBy
    }
  }
  return task.meetingId
    ? {
        taskId: null,
        chat: { kind: 'meeting', meetingId: task.meetingId },
        chatTitle: task.meetingTitle ?? task.title,
        withDue: Boolean(task.invitation),
        asker: task.askedBy ?? t('meetings.bot.name', 'Meeting agent')
      }
    : {
        taskId: task.id,
        chat: { kind: 'task', taskId: task.id },
        chatTitle: agentOf(task.id),
        withDue: true
      }
}

/** Pola asks in inAX, where it is answered: the item says what about, in Pola's name, and waits. */
export function polaAskDrafts(task: HomeTask): Draft[] {
  return task.polaAsk
    ? [
        {
          kind: 'commented',
          actor: INAX_PERSON,
          data: { text: task.polaAsk.title, authorName: task.askedBy ?? '' },
          at: task.polaAsk.at
        }
      ]
    : []
}
