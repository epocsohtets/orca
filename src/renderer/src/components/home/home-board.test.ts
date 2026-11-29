import { describe, expect, it } from 'vitest'
import {
  EMPTY_HOME_BOARD_STATE,
  applyHomeBoardState,
  homeTaskTab,
  orderHomeAgents,
  sortHomeTasks,
  type HomeAgent,
  type HomeTask
} from './home-board'

const task = (id: string, patch: Partial<HomeTask> = {}): HomeTask => ({
  id,
  title: id,
  project: 'campaign',
  due: 'today',
  dueLabel: '',
  done: false,
  who: null,
  detail: '',
  ...patch
})
const labels = {
  resumed: 'resumed',
  addedDue: 'today',
  addedAgent: 'agent',
  doneReport: 'I finished it'
}
const tasks = [
  task('copy', { who: 'waiting', agentId: 'writer', question: 'A or B?' }),
  task('offer', { who: 'waiting', agentId: 'meeting', meetingId: 'weekly' }),
  task('notice', { due: 'overdue', who: 'blocked' })
]

describe('home board', () => {
  it("puts each task in its tabs; a meeting's question waits in Needs me only", () => {
    expect(homeTaskTab(tasks[2])).toEqual(['today', 'late'])
    expect(homeTaskTab(tasks[1])).toEqual(['today', 'waiting'])
    expect(homeTaskTab({ ...tasks[1], meetingAsk: true })).toEqual(['waiting'])
    expect(sortHomeTasks(tasks).map((entry) => entry.id)).toEqual(['copy', 'offer', 'notice'])
  })

  it("keeps what I made today and what an agent is on above dated work, with no drop record of this Mac's", () => {
    const now = new Date(2026, 10, 29, 15).getTime()
    const rest = { due: 'week' as const, dueLabel: '' }
    const sorted = sortHomeTasks(
      [
        task('late', { due: 'overdue', dueAt: now - 86_400_000 }),
        task('yesterday', { ...rest, createdAt: now - 86_400_000 }),
        task('agent', { ...rest, loop: 'working' }),
        task('made-today', { ...rest, createdAt: new Date(2026, 10, 29, 9).getTime() })
      ],
      now
    )
    expect(sorted.map((entry) => entry.id)).toEqual(['agent', 'made-today', 'late', 'yesterday'])
  })

  it('hands an answered task back to its agent and finishes what I finished', () => {
    const next = applyHomeBoardState(
      tasks,
      {
        ...EMPTY_HOME_BOARD_STATE,
        answers: { copy: 'a' },
        doneTaskIds: ['notice']
      },
      labels
    )
    expect(next.map((entry) => [entry.id, entry.who, entry.done])).toEqual([
      ['copy', 'agentWorking', false],
      ['offer', 'waiting', false],
      ['notice', 'blocked', true]
    ])
  })

  it('lists agents that wait on me first and clears the wait once I answered', () => {
    const agent = (id: string, state: HomeAgent['state']): HomeAgent => ({
      id,
      name: id,
      doing: '',
      state,
      stage: 1,
      last: '',
      lines: []
    })
    const agents = [agent('research', 'working'), agent('writer', 'waiting'), agent('rest', 'idle')]
    const agentLabels = { resumedLast: 'now', recording: 'recording' }
    expect(orderHomeAgents(agents, tasks, false, agentLabels).map((entry) => entry.id)).toEqual([
      'writer',
      'research',
      'rest'
    ])
    const answered = applyHomeBoardState(
      tasks,
      { ...EMPTY_HOME_BOARD_STATE, answers: { copy: 'a' } },
      labels
    )
    expect(orderHomeAgents(agents, answered, false, agentLabels)[0].state).toBe('working')
  })
})
