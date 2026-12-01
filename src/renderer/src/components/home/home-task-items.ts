// My 업무 as Orca's bot items: one item per task, its history as the item's events, and what is asked of me
// as the item's ask. Decisions with no task (an invitation, a request to see minutes, records with no task)
// are items of their own. The item panel's own components read these; nothing here draws.
import type { BotItemAsk } from '../../../../shared/bots/bot-item-ask'
import type { BotItemActor } from '../../../../shared/bots/bot-items'
import { homeDayEndMove, type HomeDayEndCard } from './home-day-end'
import {
  homeLoopDraftAt,
  homeLoopFollowUps,
  homeLoopHandedByLine,
  homeLoopQuestionAt,
  homeLoopReached,
  homeLoopStepAt,
  type InaxStatus
} from './home-task-loop'
import {
  buildHomeLoopScript,
  homeLoopAnswerText,
  homeLoopKickoff,
  homeLoopNoted,
  inaxStatusLabels
} from './home-task-loop-script'
import {
  HOME_TASKS_BOT_ID,
  BOT_STATUS,
  ME,
  INAX_PERSON,
  agentLine,
  askData,
  myLine,
  taskItemUid,
  type Draft,
  type HomeItemAnswer,
  type HomeItemEntry,
  type HomeItemsInput
} from './home-task-item-model'
import {
  homeAnsweredLine,
  homeDayEndAnswer,
  homeDayEndAsk,
  homeItemPlace,
  makeHomeItemEntry,
  polaAskDrafts
} from './home-task-item-entry'
import { buildPeerTaskItems, buildRecordsItem } from './home-task-items-unlisted'
import { buildDayEndPassItems } from './home-day-end-pass-item'
import { meetingRowAsk } from './home-task-item-asks'
import { homeAgentName } from './home-board'

export function buildHomeTaskItems(input: HomeItemsInput): HomeItemEntry[] {
  const { t, view, board, agentName, stamp } = input
  const bot: BotItemActor = {
    kind: 'bot',
    botId: HOME_TASKS_BOT_ID,
    chatId: 'agent'
  }
  const labels = inaxStatusLabels(t)
  const now = Date.now()
  const entries: HomeItemEntry[] = []
  const dayEndCards = input.evening ? view.dayEnd : []
  const agentOf = (taskId: string): string =>
    homeAgentName(view.agents, {
      id: taskId,
      agentId: view.tasks.find((task) => task.id === taskId)?.agentId
    }) ?? agentName
  const ctx = { t, agentName, agentOf, snoozed: input.snoozed, now }
  /** The day-end ask comes after everything the task holds when it first shows, and stays there: a host never
   *  moves an event, and an item view reads only what comes after what it has. */
  const openDayEndAt = (uid: string, drafts: readonly Draft[], loopAt?: number): number => {
    const at = stamp(
      `dayend:${uid}${loopAt ? `:${loopAt}` : ''}`,
      Math.max(now, ...drafts.map((draft) => draft.at + 1))
    )
    input.askedAt.set(uid, at)
    return at
  }
  const pushEntry = (
    ...args: Parameters<typeof makeHomeItemEntry> extends [unknown, ...infer R] ? R : never
  ): HomeItemEntry => {
    const entry = makeHomeItemEntry(ctx, ...args)
    entries.push(entry)
    return entry
  }
  const answered = (uid: string, key: string, words: string, at: number, to?: InaxStatus): Draft =>
    homeAnsweredLine(input.sent.get(`${uid}\u0000${key}`), words, at, to)

  // A colleague reads 마코's tasks only.
  if (!input.own) {
    entries.push(...buildPeerTaskItems(ctx, view.boardTasks))
  } else if (input.team) {
    entries.push(...buildPeerTaskItems(ctx, input.team.tasks, input.team.owner))
  }

  // 오늘 업무 정리 is no 업무: its row is its own item, after them.
  const tasks = view.tasks.filter((task) => !task.pass)
  tasks.forEach((task, index) => {
    const uid = taskItemUid(task.id)
    const drafts: Draft[] = []
    const loop = board.loops[task.id]
    const saved = board.dayEnd.flatMap((entry) =>
      entry.kind === 'task' && entry.id === task.id ? [entry] : []
    )
    const savedNotes = new Set(saved.map((entry) => entry.noteId))
    for (const entry of saved) {
      // An agent's question answered in the day-end pass closed the day for it: nothing more was asked.
      if (entry.noteId === null && entry.status === null && !entry.answer) {
        continue
      }
      const savedAt = entry.at ?? now
      const note = (task.notes ?? []).find((candidate) => candidate.id === entry.noteId)
      const status = entry.status ?? task.status ?? 'todo'
      const ask = homeDayEndAsk(t, task, note?.by === 'agentConfirmed' ? note.text : null, null)
      const askAt = Math.min(input.askedAt.get(uid) ?? savedAt - 2, savedAt - 2)
      drafts.push({
        kind: 'commented',
        actor: bot,
        data: askData(ask),
        at: askAt
      })
      drafts.push(
        answered(
          uid,
          'dayend',
          entry.answer ?? (note?.by === 'me' ? note.text : labels[status]),
          savedAt + 1,
          homeDayEndMove(entry)
        )
      )
    }
    for (const note of task.notes ?? []) {
      const requestId = input.noteRequests.get(note.id)
      // A line saved from the day-end ask is that ask and my answer below, not a second copy.
      if (savedNotes.has(note.id)) {
        continue
      }
      drafts.push({
        kind: 'commented',
        actor: note.by === 'me' ? ME : note.by === 'person' ? INAX_PERSON : bot,
        data: {
          text: note.text,
          // My line on the task is a comment of its own (as `myLine`), never the answer to an ask the item shows.
          ...(note.by === 'me' ? { plain: true } : {}),
          ...(requestId ? { requestId } : {}),
          ...(note.author ? { authorName: note.author } : {})
        },
        at: note.at
      })
      if (note.statusChanged !== false) {
        drafts.push({
          kind: 'status',
          actor: ME,
          data: { from: null, to: BOT_STATUS[note.status] },
          at: note.at + 1
        })
      }
    }
    if (
      task.statusAt !== undefined &&
      !(task.notes ?? []).some((note) => note.at === task.statusAt)
    ) {
      drafts.push({
        kind: 'status',
        actor: ME,
        data: { from: null, to: BOT_STATUS[task.status ?? 'todo'] },
        at: task.statusAt
      })
    }
    let open: { ask: BotItemAsk; at: number; answer: HomeItemAnswer } | null = null
    if (loop?.chatOnly) {
      // A comment on an inAX task gets no reply: inAX writes none.
      for (const said of task.inaxStatus ? [] : loop.said) {
        drafts.push({
          kind: 'commented',
          actor: bot,
          data: { text: homeLoopNoted(t) },
          at: said.at + 1
        })
      }
    } else if (loop) {
      const script = buildHomeLoopScript(t, task, loop)
      const askAt = homeLoopQuestionAt(loop)
      // The conversation as the chat tab has it: my hand-over, the agent's plan, its reply to each line I wrote.
      if (!homeLoopHandedByLine(loop)) {
        // before the status move it caused
        drafts.push(myLine(homeLoopKickoff(t, task.title), loop.startedAt - 1))
      }
      // Starting moved an inAX task still to do to 진행 중 (startHomeLoop): the history has that move as the chat
      // does, and an ask shown before it stops waiting.
      if (task.inaxStatus && !loop.keepStatus && task.statusAt !== loop.startedAt) {
        drafts.push({
          kind: 'status',
          actor: ME,
          data: { from: null, to: 'working' },
          at: loop.startedAt
        })
      }
      if (script.plan) {
        drafts.push(agentLine(bot, script.plan, loop.startedAt + 1))
      }
      const ask: BotItemAsk = {
        questions: [
          {
            prompt: script.question,
            options: script.choices.map((choice) => ({ label: choice.label })),
            ...(script.choices.some((choice) => choice.recommended)
              ? {
                  recommended: script.choices.findIndex((choice) => choice.recommended)
                }
              : {})
          }
        ]
      }
      const answer: HomeItemAnswer = {
        kind: 'loop',
        taskId: task.id,
        choices: script.choices
      }
      if (loop.answer) {
        drafts.push({
          kind: 'commented',
          actor: bot,
          data: askData(ask),
          at: askAt
        })
        drafts.push(answered(uid, `loop`, homeLoopAnswerText(script, loop), loop.answer.at))
        const draftAt = homeLoopDraftAt(loop)
        if (draftAt !== null && homeLoopReached(loop, draftAt, now)) {
          drafts.push({
            kind: 'commented',
            actor: bot,
            data: { text: script.draft ?? script.next },
            at: draftAt
          })
        }
      } else if (task.loop === 'question') {
        open = { ask, at: askAt, answer }
      }
      const followUps = homeLoopFollowUps(loop)
      for (const said of loop.said) {
        if (!(task.notes ?? []).some((note) => note.at === said.at)) {
          drafts.push(myLine(said.text, said.at))
        }
        // The agent's step for a line I wrote after its result, as the chat has it.
        const stepAt = homeLoopStepAt(loop, said)
        if (script.followUp && followUps.includes(said) && homeLoopReached(loop, stepAt, now)) {
          drafts.push({
            kind: 'commented',
            actor: bot,
            data: { text: script.followUp(said) },
            at: stepAt
          })
        }
      }
    }
    const sampleAsk = view.sampleAsks[task.id]
    if (sampleAsk) {
      const ask: BotItemAsk = {
        ...(sampleAsk.context ? { context: sampleAsk.context } : {}),
        questions: [
          {
            prompt: sampleAsk.question,
            options: sampleAsk.choices.map((choice) => ({
              label: choice.label
            })),
            ...(sampleAsk.choices.some((choice) => choice.recommended)
              ? {
                  recommended: sampleAsk.choices.findIndex((choice) => choice.recommended)
                }
              : {})
          }
        ]
      }
      const askAt = stamp(`ask:${uid}`, sampleAsk.at)
      const choice = board.answers[task.id]
      const answer: HomeItemAnswer = {
        kind: 'board',
        taskId: task.id,
        choices: sampleAsk.choices
      }
      if (choice !== undefined) {
        drafts.push({
          kind: 'commented',
          actor: bot,
          data: askData(ask),
          at: askAt
        })
        const label = sampleAsk.choices.find((entry) => entry.id === choice)?.label ?? choice
        drafts.push(answered(uid, 'board', label, askAt + 60_000))
      } else if (!task.done) {
        open = { ask, at: askAt, answer }
      }
    }
    const card = dayEndCards.find(
      (entry): entry is Extract<HomeDayEndCard, { kind: 'task' }> =>
        entry.kind === 'task' && entry.id === task.id
    )
    // While its agent works the day-end ask waits; it opens after the result, never before my hand-over.
    if (!open && card && task.loop !== 'working') {
      open = {
        // A star only for a status the agent proposes: never on the one the task already has.
        ask: homeDayEndAsk(t, task, card.suggestion, card.proposed),
        // After what the task already holds: the ask is the day's last word on it.
        at: openDayEndAt(uid, drafts, board.loops[task.id]?.startedAt),
        answer: homeDayEndAnswer(t, card)
      }
    }
    const meetingAsk = task.meetingId
      ? meetingRowAsk(t, task, board, input, uid, answered, drafts)
      : null
    if (meetingAsk) {
      open = meetingAsk
    }
    drafts.push(...polaAskDrafts(task))
    pushEntry(uid, index + 1, task, drafts, open, homeItemPlace(t, task, agentOf))
  })

  const records = buildRecordsItem(ctx, input, dayEndCards)
  entries.push(...buildDayEndPassItems(ctx, view.tasks), ...(records ? [records] : []))
  return entries
}
