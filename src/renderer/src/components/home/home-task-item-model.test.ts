import { describe, expect, it } from 'vitest'
import { botItemQuestionShape } from '../../../../shared/bots/bot-item-ask'
import { homeItemAnswerWords, homeItemAnswerWrite } from './home-task-item-model'
import type { HomeTask } from './home-board'

describe('homeItemAnswerWrite', () => {
  it('saves each record line the comment answered, and leaves the rest', () => {
    const ask = {
      questions: [
        { prompt: 'Figma · 10:20', options: [{ label: 'Copy' }, { label: 'Not work' }] },
        { prompt: 'Browser · 11:00', options: [{ label: 'Copy' }, { label: 'Not work' }] }
      ]
    }
    const shape = botItemQuestionShape({ text: '', ask })
    const words = homeItemAnswerWords(shape, 'Figma · 10:20 → Not work\nBrowser · 11:00 →')
    expect(
      homeItemAnswerWrite(
        {
          kind: 'records',
          records: [{ id: 'r1' }, { id: 'r2' }],
          tasks: [{ id: 'copy', label: 'Copy' }],
          notWork: 'Not work'
        },
        words
      )
    ).toEqual({
      kind: 'records',
      save: { kind: 'records', answers: [{ recordId: 'r1', answer: 'notWork' }] }
    })
  })

  it("never sends the agent's scripted note as my inAX comment: a picked status sends the status alone", () => {
    const base: HomeTask = {
      id: 't',
      title: 'T',
      due: 'today',
      dueLabel: '',
      done: false,
      who: null,
      detail: '',
      status: 'inProgress'
    }
    const answer = (task: Partial<HomeTask>) => ({
      kind: 'dayEnd' as const,
      card: {
        kind: 'task' as const,
        id: 't',
        task: { ...base, ...task },
        timeline: [],
        suggestion: 'I drafted it. Please review.',
        proposed: null
      },
      choices: [{ key: 'DONE', label: 'Done', work: 'done' as const }],
      current: 'IN_PROGRESS'
    })
    const inax = homeItemAnswerWrite(answer({ inaxStatus: 'IN_PROGRESS' }), ['Done'])
    expect(inax?.kind === 'dayEnd' && inax.save).toMatchObject({
      text: '',
      byAgent: false,
      status: 'done'
    })
    // The signed-out sample keeps the agent's note on its own board.
    const sample = homeItemAnswerWrite(answer({}), ['Done'])
    expect(sample?.kind === 'dayEnd' && sample.save).toMatchObject({
      text: 'I drafted it. Please review.',
      byAgent: true
    })
  })
})
