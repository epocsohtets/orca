import { appendFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain } from 'electron'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import {
  InaxApiError,
  createInaxClient,
  inaxCreatedTaskTitle,
  inaxTokenPageUrl,
  type InaxClient
} from '../inax/inax-api'
import { clearInaxToken, readInaxToken, saveInaxToken } from '../inax/inax-token-store'
import type {
  InaxAccount,
  InaxComment,
  InaxConnection,
  InaxCalendarEvent,
  InaxHomeFeed,
  InaxResult,
  InaxTask,
  InaxTeam,
  InaxTeamTask
} from '../../shared/inax/inax-types'
import type {
  SettlementOutlierRule,
  SettlementSummary
} from '../../shared/task-agent/task-agent-types'

let account: InaxAccount | null = null

export const DEMO_RESET_REQUEST_FILE = 'poc-demo-reset.request'

async function run<T>(work: () => Promise<T>): Promise<InaxResult<T>> {
  try {
    return { ok: true, value: await work() }
  } catch (error) {
    if (error instanceof InaxApiError) {
      return { ok: false, error: error.toResult() }
    }
    // Never echo the token: only the error's own message goes back.
    return {
      ok: false,
      error: { kind: 'failed', message: error instanceof Error ? error.message : String(error) }
    }
  }
}

async function client(): Promise<{ api: InaxClient; me: InaxAccount }> {
  const token = await readInaxToken()
  if (!token) {
    throw new InaxApiError('unauthorized', 'Not signed in to inAX')
  }
  const api = createInaxClient(token)
  account ??= await api.me()
  return { api, me: account }
}

export function registerInaxHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('inax:getConnection', async (): Promise<InaxConnection> => {
    const tokenPageUrl = inaxTokenPageUrl()
    if (!(await readInaxToken().catch(() => null))) {
      return { connected: false, tokenPageUrl }
    }
    const result = await run(async () => (await client()).me)
    return result.ok
      ? { connected: true, account: result.value, tokenPageUrl }
      : { connected: true, account: null, error: result.error, tokenPageUrl }
  })

  ipc.handle('inax:connect', async (_event, token: unknown): Promise<InaxResult<InaxAccount>> => {
    const trimmed = typeof token === 'string' ? token.trim() : ''
    if (!trimmed) {
      return { ok: false, error: { kind: 'unauthorized', message: 'Enter a personal API token' } }
    }
    // Check the token before keeping it: a token inAX refuses is never stored.
    const result = await run(() => createInaxClient(trimmed).me())
    if (result.ok) {
      await saveInaxToken(trimmed)
      account = result.value
    }
    return result
  })

  ipc.handle('inax:disconnect', async (): Promise<void> => {
    account = null
    await clearInaxToken()
  })

  ipc.handle('inax:listTasks', (): Promise<InaxResult<InaxTask[]>> =>
    run(async () => (await client()).api.listMyTasks())
  )

  ipc.handle(
    'inax:setStatus',
    (_event, taskId: unknown, status: unknown): Promise<InaxResult<InaxTask>> =>
      run(async () => (await client()).api.setStatus(String(taskId), String(status)))
  )

  ipc.handle('inax:listComments', (_event, taskId: unknown): Promise<InaxResult<InaxComment[]>> =>
    run(async () => {
      const { api, me } = await client()
      return api.listComments(String(taskId), me.membershipId)
    })
  )

  ipc.handle('inax:homeFeed', (): Promise<InaxResult<InaxHomeFeed>> =>
    run(async () => {
      const { api, me } = await client()
      return api.homeFeed(me.membershipId, await api.listMyTasks())
    })
  )

  ipc.handle(
    'inax:calendar',
    (_event, startMs: unknown, endMs: unknown): Promise<InaxResult<InaxCalendarEvent[]>> =>
      run(async () => (await client()).api.calendar(Number(startMs), Number(endMs)))
  )

  ipc.handle('inax:team', (_event, organizationId: unknown): Promise<InaxResult<InaxTeam>> =>
    run(async () => {
      const { api, me } = await client()
      return api.team(me.membershipId, typeof organizationId === 'string' ? organizationId : null)
    })
  )

  ipc.handle(
    'inax:memberTasks',
    (_event, organizationId: unknown, membershipId: unknown): Promise<InaxResult<InaxTeamTask[]>> =>
      run(async () =>
        (await client()).api.memberTasks(String(organizationId), String(membershipId))
      )
  )

  ipc.handle(
    'inax:addComment',
    (_event, taskId: unknown, text: unknown): Promise<InaxResult<void>> =>
      run(async () => (await client()).api.addComment(String(taskId), String(text)))
  )

  ipc.handle('inax:createTask', (_event, input: unknown): Promise<InaxResult<InaxTask>> =>
    run(async () => {
      const raw = typeof input === 'object' && input !== null ? input : {}
      const asked = 'title' in raw ? String(raw.title).trim() : ''
      const title = asked && inaxCreatedTaskTitle(asked).slice(0, 200)
      if (!title) {
        throw new InaxApiError('failed', 'A task needs a title')
      }
      const due = 'dueDate' in raw ? String(raw.dueDate ?? '') : ''
      const task = await (
        await client()
      ).api.createTask({
        title,
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
        description: 'description' in raw ? String(raw.description ?? '') : ''
      })
      // shortcut: every task made before the 2026-11-30 demo is a test task, kept in this log so it can be
      // deleted after the demo; drop the log when the app makes real tasks.
      await appendFile(
        join(app.getPath('userData'), 'inax-created-tasks.jsonl'),
        `${JSON.stringify({ id: task.id, title: task.title, at: new Date().toISOString() })}\n`
      ).catch(() => undefined)
      return task
    })
  )

  // The task agent's settlement step on a task's folder; local files only, nothing goes to inAX.
  ipc.handle(
    'inax:summarizeSettlement',
    async (
      _event,
      folder: unknown,
      rule: SettlementOutlierRule
    ): Promise<InaxResult<SettlementSummary | null>> =>
      run(async () => {
        const { summarizeSettlementFolder } = await import('../task-agent/settlement-workbook')
        return summarizeSettlementFolder(String(folder), rule)
      })
  )

  // `pnpm demo:reset` leaves this file with the app closed; the first window to ask after a start takes it.
  ipc.handle('inax:takeDemoReset', async (): Promise<boolean> =>
    unlink(join(app.getPath('userData'), DEMO_RESET_REQUEST_FILE)).then(
      () => true,
      () => false
    )
  )
}
