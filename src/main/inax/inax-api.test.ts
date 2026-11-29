import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createInaxClient, inaxTokenPageUrl } from './inax-api'
import {
  FAKE_INAX_LOCKED_TASK,
  FAKE_INAX_TOKEN,
  startFakeInaxServer
} from './fake-inax-server.test-fixture'

describe('inAX classic client against a server that answers like inAX', () => {
  let server: Awaited<ReturnType<typeof startFakeInaxServer>>
  beforeAll(async () => {
    server = await startFakeInaxServer()
  })
  afterAll(() => server.close())

  it('reads my tasks, writes a status, and reads back the comment it adds', async () => {
    const api = createInaxClient(FAKE_INAX_TOKEN, server.baseUrl)
    const me = await api.me()
    expect(me).toEqual({
      membershipId: 'm-me',
      name: '마코',
      email: 'mako@example.com',
      workspace: '마이다스인'
    })

    const tasks = await api.listMyTasks()
    expect(tasks.map((task) => [task.id, task.status])).toContainEqual(['t-1', 'PENDING'])

    expect((await api.setStatus('t-1', 'IN_PROGRESS')).status).toBe('IN_PROGRESS')
    expect((await api.listMyTasks()).find((task) => task.id === 't-1')?.status).toBe('IN_PROGRESS')

    const before = await api.listComments('t-2', me.membershipId)
    // Deleted threads drop out, the block text wins over a cut bodyText, and mention markers read as @name.
    expect(before.map((c) => [c.author, c.text, c.mine])).toEqual([
      ['김하늘', '@마코 11월분 영수증 먼저 부탁드려요.', false],
      ['마코', '오늘 오후까지 올릴게요.', true]
    ])
    await api.addComment('t-2', '올렸습니다.\n확인 부탁드려요.')
    const after = await api.listComments('t-2', me.membershipId)
    expect(after.at(-1)).toMatchObject({ text: '올렸습니다.\n확인 부탁드려요.', mine: true })
  })

  it('points at inAX web for the API in use', () => {
    expect(inaxTokenPageUrl({})).toBe('https://inax.midasin.com/settings?section=account')
    expect(inaxTokenPageUrl({ INAX_API_BASE_URL: 'https://api.inax.kr-dv-jainwon.com/' })).toBe(
      'https://inax.kr-dv-jainwon.com/settings?section=account'
    )
  })

  it('tells a refused token, a refused write, and an unreachable host apart', async () => {
    await expect(createInaxClient('inax_pat_wrong', server.baseUrl).me()).rejects.toMatchObject({
      kind: 'unauthorized'
    })
    await expect(
      createInaxClient(FAKE_INAX_TOKEN, server.baseUrl).setStatus(FAKE_INAX_LOCKED_TASK, 'DONE')
    ).rejects.toMatchObject({ kind: 'forbidden' })
    await expect(
      createInaxClient(FAKE_INAX_TOKEN, 'http://127.0.0.1:1').me()
    ).rejects.toMatchObject({
      kind: 'offline'
    })
  })
})
