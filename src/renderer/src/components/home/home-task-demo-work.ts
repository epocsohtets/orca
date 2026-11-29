import { toast } from 'sonner'
import { ensureTaskWorkspace } from '@/components/work/work-task-workspace'
import { useInaxStore } from '@/lib/inax/inax-store'
import { useHomeBoardStore } from './home-board-store'
import type { HomeLoopWork, HomeTaskLoop } from './home-task-loop'
import { homeDemoStepText, homeDemoTaskKind, type HomeDemoTaskKind } from './home-task-demo-scripts'
import { WIKI_FILE, wikiMarkdown, wikiOutline } from './home-task-demo-wiki'

/**
 * Saves the work on the loop, or on the line I wrote (`saidAt`) that asked for it again, with the step's words
 * as they read now: the chat shows those, never words a later build would compute from the same loop.
 */
function saveWork(
  taskId: string,
  kind: HomeDemoTaskKind,
  done: HomeLoopWork,
  saidAt?: number
): void {
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    if (!loop) {
      return state
    }
    const withWork = (work: HomeLoopWork): HomeTaskLoop =>
      saidAt === undefined
        ? { ...loop, work }
        : {
            ...loop,
            said: loop.said.map((said) => (said.at === saidAt ? { ...said, work } : said))
          }
    const next = withWork({ ...done, text: homeDemoStepText(kind, withWork(done), saidAt) })
    return { loops: { ...state.loops, [taskId]: next } }
  })
}

const running = new Set<string>()

/**
 * The demo task's real work once I have answered: the wiki outline or the settlement workbook, written into the
 * task's folder, which the workspace's 파일 tab shows. Nothing goes to inAX.
 */
export async function runHomeDemoTaskWork(taskId: string, saidAt?: number): Promise<void> {
  // A line written while the work runs waits for it, then runs on the folder as it is then.
  while (saidAt !== undefined && running.has(taskId)) {
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  const loop = useHomeBoardStore.getState().loops[taskId]
  const title = useInaxStore.getState().tasks?.find((task) => task.id === taskId)?.title ?? ''
  const kind = homeDemoTaskKind(title)
  // A later line runs it again: the wiki outline is revised to fit the line, the settlement reads the folder anew.
  if (!loop?.answer || !kind || running.has(taskId)) {
    return
  }
  running.add(taskId)
  try {
    await ensureTaskWorkspace(taskId, title)
    const folder = useHomeBoardStore.getState().loops[taskId]?.folder
    if (!folder) {
      saveWork(taskId, kind, { error: '업무 폴더를 만들지 못했습니다.' }, saidAt)
      return
    }
    const sep = folder.includes('\\') ? '\\' : '/'
    if (kind === 'wiki') {
      const file = `${folder}${sep}${WIKI_FILE}`
      await window.api.fs.writeFile({
        filePath: file,
        content: wikiMarkdown(wikiOutline(loop, saidAt).outline)
      })
      saveWork(taskId, kind, { file }, saidAt)
      return
    }
    const result = await window.api.inax.summarizeSettlement(
      folder,
      loop.answer.choiceId === 'b' ? { kind: 'over', won: 500_000 } : { kind: 'average', times: 3 }
    )
    saveWork(
      taskId,
      kind,
      result.ok
        ? { file: result.value?.resultPath ?? null, settlement: result.value }
        : { error: result.error.message },
      saidAt
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(message)
    saveWork(taskId, kind, { error: message }, saidAt)
  } finally {
    running.delete(taskId)
  }
}
