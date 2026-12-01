import type { InaxTask, InaxTaskCreate } from '../../shared/inax/inax-types'

/**
 * What is known of one create, by the key of the thing it is for (a meeting's follow-up): the intent, written
 * before inAX is asked, and the task's id once inAX answered. A key with an id is never created again.
 */
export type InaxCreateEntry = { title: string; dueDate: string | null; at: number; taskId?: string }
export type InaxCreateLedger = Record<string, InaxCreateEntry>

export type InaxCreateOnceDeps = {
  read: () => Promise<InaxCreateLedger>
  /** Durable before it resolves: the next step may be the last one this process takes. */
  write: (ledger: InaxCreateLedger) => Promise<void>
  create: (input: InaxTaskCreate) => Promise<InaxTask>
  list: () => Promise<InaxTask[]>
  now: () => number
}

// inAX stamps a task when it takes the create, a little after the intent was written here.
const CLOCK_SLACK_MS = 120_000

let turn: Promise<unknown> = Promise.resolve()

/**
 * Creates the task for `key` on inAX once, whatever happens between its steps. An intent with no id means the
 * process ended after asking inAX and before recording the answer: inAX's own list then says whether the task
 * was made (same title and date, made since the intent, claimed by no other key), and it is taken, not made again.
 * Null when inAX no longer lists a task this key made: it is not made a second time.
 */
export function createInaxTaskOnce(
  key: string,
  input: InaxTaskCreate,
  deps: InaxCreateOnceDeps
): Promise<InaxTask | null> {
  // One at a time: two creates that read the ledger together would each write it without the other's entry.
  const mine = turn.then(async () => {
    const ledger = await deps.read()
    const known = ledger[key]
    if (known?.taskId) {
      return (await deps.list()).find((task) => task.id === known.taskId) ?? null
    }
    if (known) {
      const claimed = new Set(Object.values(ledger).map((entry) => entry.taskId))
      const made = (await deps.list()).find(
        (task) =>
          task.title === known.title &&
          (task.dueDate ?? null) === known.dueDate &&
          !claimed.has(task.id) &&
          Date.parse(task.createdAt ?? '') >= known.at - CLOCK_SLACK_MS
      )
      if (made) {
        await deps.write({ ...ledger, [key]: { ...known, taskId: made.id } })
        return made
      }
    }
    const intent = { title: input.title, dueDate: input.dueDate, at: deps.now() }
    await deps.write({ ...ledger, [key]: intent })
    const task = await deps.create(input)
    await deps.write({ ...(await deps.read()), [key]: { ...intent, taskId: task.id } })
    return task
  })
  turn = mine.catch(() => undefined)
  return mine
}
