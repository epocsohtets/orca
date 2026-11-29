import { toast } from 'sonner'
import { ensureTaskWorkspace } from '@/components/work/work-task-workspace'
import { useInaxStore } from '@/lib/inax/inax-store'
import { useHomeBoardStore } from './home-board-store'
import type { HomeLoopWork } from './home-task-loop'
import { WIKI_FILE, homeDemoTaskKind, wikiMarkdown } from './home-task-demo-scripts'

function saveWork(taskId: string, work: HomeLoopWork): void {
  useHomeBoardStore.setState((state) => {
    const loop = state.loops[taskId]
    return loop ? { loops: { ...state.loops, [taskId]: { ...loop, work } } } : state
  })
}

const running = new Set<string>()

/**
 * The demo task's real work once I have answered: the wiki outline or the settlement workbook, written into the
 * task's folder, which the workspace's 파일 tab shows. Nothing goes to inAX.
 */
export async function runHomeDemoTaskWork(taskId: string): Promise<void> {
  const loop = useHomeBoardStore.getState().loops[taskId]
  const title = useInaxStore.getState().tasks?.find((task) => task.id === taskId)?.title ?? ''
  const kind = homeDemoTaskKind(title)
  if (!loop?.answer || !kind || running.has(taskId)) {
    return
  }
  running.add(taskId)
  try {
    await ensureTaskWorkspace(taskId, title)
    const folder = useHomeBoardStore.getState().loops[taskId]?.folder
    if (!folder) {
      saveWork(taskId, { error: '업무 폴더를 만들지 못했습니다.' })
      return
    }
    const sep = folder.includes('\\') ? '\\' : '/'
    if (kind === 'wiki') {
      const file = `${folder}${sep}${WIKI_FILE}`
      await window.api.fs.writeFile({ filePath: file, content: wikiMarkdown(loop) })
      saveWork(taskId, { file })
      return
    }
    const result = await window.api.inax.summarizeSettlement(
      folder,
      loop.answer.choiceId === 'b' ? { kind: 'over', won: 500_000 } : { kind: 'average', times: 3 }
    )
    saveWork(
      taskId,
      result.ok
        ? { file: result.value?.resultPath ?? null, settlement: result.value }
        : { error: result.error.message }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(message)
    saveWork(taskId, { error: message })
  } finally {
    running.delete(taskId)
  }
}
