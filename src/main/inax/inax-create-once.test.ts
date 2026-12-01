import { describe, expect, it } from 'vitest'
import type { InaxTask, InaxTaskCreate } from '../../shared/inax/inax-types'
import { createInaxTaskOnce, type InaxCreateLedger } from './inax-create-once'

const AT = Date.parse('2026-12-01T06:00:00Z')
const INPUT: InaxTaskCreate = {
  title: '11월 정산 취합본 제출',
  dueDate: '2026-12-04',
  description: ''
}

/** inAX and the ledger file as they are, with every create counted; `dieAfterCreate` ends the process there. */
function world(ledger: InaxCreateLedger = {}, tasks: InaxTask[] = []) {
  const state = { ledger, tasks, creates: 0, dieAfterCreate: false }
  const deps = {
    read: async () => structuredClone(state.ledger),
    write: async (next: InaxCreateLedger) => {
      state.ledger = structuredClone(next)
    },
    list: async () => state.tasks,
    now: () => AT,
    create: async (input: InaxTaskCreate): Promise<InaxTask> => {
      state.creates += 1
      const task: InaxTask = {
        id: `t-${state.tasks.length + 1}`,
        title: input.title,
        status: 'PENDING',
        dueDate: input.dueDate,
        updatedAt: null,
        createdAt: new Date(AT + 2_000).toISOString(),
        requester: null,
        labels: [],
        organizationTask: null
      }
      state.tasks = [...state.tasks, task]
      if (state.dieAfterCreate) {
        throw new Error('the process ended')
      }
      return task
    }
  }
  return { state, deps }
}

describe('a follow-up’s task on inAX', () => {
  it('is made once however often it is asked for, and each follow-up gets its own', async () => {
    const { state, deps } = world()
    const first = await createInaxTaskOnce('meeting-1:f1', INPUT, deps)
    expect(await createInaxTaskOnce('meeting-1:f1', INPUT, deps)).toEqual(first)
    // The same words in another follow-up are another task.
    const [second, again] = await Promise.all([
      createInaxTaskOnce('meeting-1:f2', INPUT, deps),
      createInaxTaskOnce('meeting-1:f2', INPUT, deps)
    ])
    expect(second?.id).not.toBe(first?.id)
    expect(again).toEqual(second)
    expect(state.creates).toBe(2)
  })

  it('is not made again when the process ended between inAX’s answer and the record of it', async () => {
    const { state, deps } = world()
    state.dieAfterCreate = true
    await expect(createInaxTaskOnce('meeting-1:f1', INPUT, deps)).rejects.toThrow()
    expect(state.ledger['meeting-1:f1']).toEqual({
      title: INPUT.title,
      dueDate: INPUT.dueDate,
      at: AT
    })
    state.dieAfterCreate = false
    // After the restart: inAX lists the task, so it is taken.
    expect((await createInaxTaskOnce('meeting-1:f1', INPUT, deps))?.id).toBe('t-1')
    expect(state.creates).toBe(1)
    expect(state.ledger['meeting-1:f1'].taskId).toBe('t-1')
  })

  it('is made when the process ended before inAX was asked, and an older task of the same words is not taken for it', async () => {
    const old: InaxTask = {
      id: 't-old',
      title: INPUT.title,
      status: 'DONE',
      dueDate: INPUT.dueDate,
      updatedAt: null,
      createdAt: new Date(AT - 86_400_000).toISOString(),
      requester: null,
      labels: [],
      organizationTask: null
    }
    const { state, deps } = world(
      { 'meeting-1:f1': { title: INPUT.title, dueDate: INPUT.dueDate, at: AT } },
      [old]
    )
    expect((await createInaxTaskOnce('meeting-1:f1', INPUT, deps))?.id).toBe('t-2')
    expect(state.creates).toBe(1)
  })

  it('is not made a second time after I deleted it on inAX', async () => {
    const { state, deps } = world()
    await createInaxTaskOnce('meeting-1:f1', INPUT, deps)
    state.tasks = []
    expect(await createInaxTaskOnce('meeting-1:f1', INPUT, deps)).toBeNull()
    expect(state.creates).toBe(1)
  })
})
