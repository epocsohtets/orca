import { toast } from 'sonner'
import { INAX_STATUS_WORDS } from '../../../../shared/inax/inax-types'
import { ensureTaskWorkspace } from '@/components/work/work-task-workspace'
import { useInaxStore } from '@/lib/inax/inax-store'
import { inaxCommentBriefs } from '@/lib/inax/inax-comment-briefs'
import type { TaskAgentBrief, WorkTextFailure } from '../../../../shared/task-agent/work-text-types'
import { useHomeBoardStore } from './home-board-store'
import type { HomeLoopStep, HomeLoopWork, HomeTaskLoop } from './home-task-loop'
import { setTaskAgentProgress } from './home-task-agent-progress'
import {
  SETTLEMENT_PLAN,
  homeTaskResultFile,
  isSettlementTask,
  linkFileName,
  settlementNoteText,
  settlementPartsAsked,
  settlementResult
} from './home-task-demo-scripts'

const loopOf = (taskId: string): HomeTaskLoop | undefined =>
  useHomeBoardStore.getState().loops[taskId]

function patchLoop(taskId: string, patch: (loop: HomeTaskLoop) => HomeTaskLoop): void {
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    return loop ? { loops: { ...state.loops, [taskId]: patch(loop) } } : state
  })
}

/** An agent line as the model reads it back: its file link is the file's name. */
const plain = (text: string): string => text.replace(/\[([^\]]+)\]\(<[^>]*>\)/g, '$1')

/** The task as its agent reads it now; `withoutLine` leaves out the line being answered. */
async function briefOf(
  taskId: string,
  loop: HomeTaskLoop,
  withoutLine?: number
): Promise<TaskAgentBrief> {
  // Read now, not from an old copy: a comment written a minute ago is a decision already made.
  const comments = await inaxCommentBriefs(taskId)
  const task = useInaxStore.getState().tasks?.find((entry) => entry.id === taskId)
  const chat = [
    ...(loop.work?.text
      ? [{ at: loop.work.at ?? 0, by: 'agent' as const, text: plain(loop.work.text) }]
      : []),
    ...loop.said.flatMap((said) =>
      said.at === withoutLine
        ? []
        : [
            { at: said.at, by: 'me' as const, text: said.text },
            ...(said.work?.text
              ? [
                  {
                    at: said.work.at ?? said.at + 1,
                    by: 'agent' as const,
                    text: plain(said.work.text)
                  }
                ]
              : [])
          ]
    )
  ].sort((a, b) => a.at - b.at)
  return {
    title: task?.title ?? loop.title ?? '',
    body: task?.description ?? '',
    status: task ? (INAX_STATUS_WORDS[task.status] ?? task.status) : '',
    due: task?.dueDate ?? null,
    folder: loop.folder ?? null,
    chat: chat.map(({ by, text }) => ({ by, text })),
    ...(comments.length > 0 ? { comments } : {})
  }
}

/** The task's title: inAX's, or the one I handed over for a task inAX does not hold. */
function titleOf(taskId: string, loop: HomeTaskLoop): string {
  return (
    useInaxStore.getState().tasks?.find((entry) => entry.id === taskId)?.title ?? loop.title ?? ''
  )
}

function fail(taskId: string, step: HomeLoopStep, error: WorkTextFailure): void {
  console.warn(`[task-agent] ${String(step)} was not written: ${error.kind}: ${error.message}`)
  patchLoop(taskId, (loop) => ({
    ...loop,
    failed: { step, kind: error.kind, ...(error.quote ? { quote: error.quote } : {}) }
  }))
}

/** Keeps a finished step on the loop, or on the line I wrote (`saidAt`) that asked for it. */
function saveWork(taskId: string, work: HomeLoopWork, saidAt?: number): void {
  const done = { ...work, at: Date.now() }
  patchLoop(taskId, (loop) =>
    saidAt === undefined
      ? { ...loop, work: done }
      : {
          ...loop,
          said: loop.said.map((said) => (said.at === saidAt ? { ...said, work: done } : said))
        }
  )
}

const running = new Set<string>()

async function runStep(
  taskId: string,
  step: HomeLoopStep,
  work: (onText: (raw: string) => void) => Promise<void>
): Promise<void> {
  running.add(taskId)
  patchLoop(taskId, ({ failed: _failed, ...loop }) => loop)
  try {
    // What the step reads shows at once: the folder's files, by name.
    const folder = loopOf(taskId)?.folder
    const entries = folder ? await window.api.fs.readDir({ dirPath: folder }).catch(() => []) : []
    setTaskAgentProgress(
      taskId,
      step,
      '',
      entries.filter((entry) => !entry.isDirectory && !/^[.~]/.test(entry.name)).map((e) => e.name)
    )
    await work((raw) => setTaskAgentProgress(taskId, step, raw))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(message)
    fail(taskId, step, { kind: 'failed', message })
  } finally {
    running.delete(taskId)
    setTaskAgentProgress(taskId, step, null)
  }
}

/** The agent's first step on a task handed to it: its plan and its one question, from the task and its folder. */
export async function runTaskAgentPlan(taskId: string): Promise<void> {
  const loop = loopOf(taskId)
  if (!loop?.live || loop.chatOnly || loop.plan || running.has(taskId)) {
    return
  }
  const title = titleOf(taskId, loop)
  if (isSettlementTask(title)) {
    // After the plan's own line in the chat, which stands just after the start.
    patchLoop(taskId, (known) => ({
      ...known,
      plan: { ...SETTLEMENT_PLAN, at: Math.max(Date.now(), known.startedAt + 3) }
    }))
    return
  }
  await runStep(taskId, 'plan', async (onText) => {
    await ensureTaskWorkspace(taskId, title)
    const current = loopOf(taskId)
    if (!current) {
      return
    }
    const result = await window.api.workText.write(
      {
        kind: 'taskPlan',
        brief: await briefOf(taskId, current),
        fileName: homeTaskResultFile(title)
      },
      onText
    )
    if (result.ok) {
      patchLoop(taskId, (known) => ({ ...known, plan: { ...result.value, at: Date.now() } }))
    } else {
      fail(taskId, 'plan', result.error)
    }
  })
}

async function settle(
  taskId: string,
  title: string,
  folder: string,
  loop: HomeTaskLoop,
  step: HomeLoopStep,
  line: HomeTaskLoop['said'][number] | undefined,
  onText: (raw: string) => void
): Promise<void> {
  const saidAt = line?.at
  const computed = await window.api.inax.summarizeSettlement(
    folder,
    loop.answer?.choiceId === 'b' ? { kind: 'over', won: 500_000 } : { kind: 'average', times: 3 }
  )
  if (!computed.ok || !computed.value) {
    const stopped: HomeLoopWork = computed.ok
      ? { file: null, settlement: null }
      : { error: computed.error.message }
    saveWork(taskId, { ...stopped, text: settlementResult(stopped).draft }, saidAt)
    return
  }
  const summary = computed.value
  const computedWork = { file: summary.resultPath, settlement: summary }
  // A line that names a part (분류, 이상값, 요약) gets that part as the code computed it, with no words added.
  if (line && settlementPartsAsked(line.text).length > 0) {
    saveWork(
      taskId,
      { ...computedWork, text: settlementResult(computedWork, line.text).draft },
      saidAt
    )
    return
  }
  // The numbers are the code's; the model words them and may use no other number.
  const note = await window.api.workText.write(
    {
      kind: 'settlementNote',
      title,
      summary,
      folder,
      comments: await inaxCommentBriefs(taskId)
    },
    onText
  )
  if (!note.ok) {
    fail(taskId, step, note.error)
    return
  }
  saveWork(taskId, { ...computedWork, text: settlementNoteText(note.value.text, summary) }, saidAt)
}

/**
 * The task's work once I have answered: its result document, written by the model from the task, its folder and
 * my answer, and saved here into the task's folder; for a line I wrote after it (`saidAt`), the same document
 * revised. The settlement task computes its workbook first. Nothing goes to inAX.
 */
export async function runHomeDemoTaskWork(taskId: string, saidAt?: number): Promise<void> {
  // A line written while the work runs waits for it, then runs on the folder as it is then.
  while (saidAt !== undefined && running.has(taskId)) {
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  const loop = loopOf(taskId)
  const line = loop?.said.find((said) => said.at === saidAt)
  // A line is revised against a result: one written before the result is part of the conversation it reads.
  const due = saidAt === undefined ? !loop?.work : Boolean(loop?.work && line && !line.work)
  if (!loop?.live || !loop.answer || !loop.plan || !due || running.has(taskId)) {
    return
  }
  const { plan, answer } = loop
  const step: HomeLoopStep = saidAt ?? 'result'
  const title = titleOf(taskId, loop)
  await runStep(taskId, step, async (onText) => {
    await ensureTaskWorkspace(taskId, title)
    const current = loopOf(taskId)
    const folder = current?.folder
    if (!current || !folder) {
      saveWork(taskId, { error: '업무 폴더를 만들지 못했습니다.' }, saidAt)
      return
    }
    if (isSettlementTask(title)) {
      await settle(taskId, title, folder, current, step, line, onText)
      return
    }
    const fileName = homeTaskResultFile(title)
    const filePath = `${folder}${folder.includes('\\') ? '\\' : '/'}${fileName}`
    const brief = await briefOf(taskId, current, saidAt)
    const result = await window.api.workText.write(
      line
        ? {
            kind: 'taskRevision',
            brief,
            fileName,
            // The file as it is now: what I changed in it by hand stays.
            document: (await window.api.fs.readFile({ filePath })).content,
            line: line.text
          }
        : {
            kind: 'taskDocument',
            brief,
            plan,
            answer:
              answer.text ??
              plan.choices[['a', 'b', 'c'].indexOf(answer.choiceId ?? '')]?.label ??
              '',
            fileName
          },
      onText
    )
    if (!result.ok) {
      fail(taskId, step, result.error)
      return
    }
    // The model returns words only: the file is written here.
    await window.api.fs.writeFile({ filePath, content: result.value.document })
    saveWork(
      taskId,
      { file: filePath, text: linkFileName(result.value.message, fileName, filePath) },
      saidAt
    )
  })
}

/** Tries the step that failed once more. */
export function retryTaskAgent(taskId: string): void {
  const step = loopOf(taskId)?.failed?.step
  if (step === 'plan') {
    void runTaskAgentPlan(taskId)
  } else if (step !== undefined) {
    void runHomeDemoTaskWork(taskId, step === 'result' ? undefined : step)
  }
}
