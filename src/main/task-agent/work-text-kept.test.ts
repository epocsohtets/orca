import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { WorkTextResult } from '../../shared/task-agent/work-text-types'
import { keptWorkText } from './work-text-kept'

const usage = { model: 'opus', ms: 1, inputTokens: 1, outputTokens: 1, calls: 1 }

describe('a meeting’s minutes, kept by the meeting’s id', () => {
  it('are written once: asked again, the same minutes come back with no second writing', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'orca-kept-'))
    let writings = 0
    const write = async (): Promise<WorkTextResult<{ text: string }>> => {
      writings += 1
      return writings === 1
        ? { ok: false, error: { kind: 'timeout', message: 'late' } }
        : { ok: true, value: { text: `writing ${writings}` }, usage }
    }
    // A writing that failed keeps nothing, so the next try writes.
    expect(await keptWorkText(directory, 'meetingMinutes:meeting-1', write)).toMatchObject({
      ok: false
    })
    const first = await keptWorkText(directory, 'meetingMinutes:meeting-1', write)
    expect(first).toMatchObject({ ok: true, value: { text: 'writing 2' } })
    expect(await keptWorkText(directory, 'meetingMinutes:meeting-1', write)).toEqual(first)
    expect(writings).toBe(2)
    // Another meeting, or the same meeting's discussion, is its own text.
    await keptWorkText(directory, 'meetingDiscussion:meeting-1', write)
    expect(writings).toBe(3)
  })
})
