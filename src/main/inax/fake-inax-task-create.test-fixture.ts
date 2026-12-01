import type { IncomingMessage } from 'node:http'
import type { Task } from './fake-inax-seed.test-fixture'

// The server file is at its line limit: it takes the seeded bodies through here.
export { withBodies } from './fake-inax-task-bodies.test-fixture'

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk))
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  return typeof parsed === 'object' && parsed !== null ? { ...parsed } : {}
}

/** POST /api/v1/tasks: the new task leads my list; `body` is the whole request, as JSON, for the write log. */
export async function createFakeTask(
  req: IncomingMessage,
  tasks: Task[],
  id: string,
  now: string
): Promise<{ task: Task; body: string }> {
  const body = await readJson(req)
  const dueDate = typeof body.dueDate === 'string' ? body.dueDate : null
  const task: Task = {
    id,
    title: String(body.title),
    status: 'PENDING',
    dueDate,
    updatedAt: now,
    createdAt: now
  }
  tasks.unshift(task)
  return { task, body: JSON.stringify(body) }
}
