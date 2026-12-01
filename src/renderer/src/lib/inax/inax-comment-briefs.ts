import type { InaxComment } from '../../../../shared/inax/inax-types'
import type { TaskCommentBrief } from '../../../../shared/task-agent/work-text-types'
import { loadInaxComments, useInaxStore } from './inax-store'

/**
 * A task's inAX comments as its agent reads them, read from inAX now (the same read the task's activity uses) and
 * oldest first. Empty when not signed in or when the read fails: the agent then works from the body alone.
 */
export async function inaxCommentBriefs(taskId: string): Promise<TaskCommentBrief[]> {
  if (useInaxStore.getState().connection !== 'signedIn') {
    return []
  }
  await loadInaxComments(taskId).catch(() => undefined)
  const comments: InaxComment[] = useInaxStore.getState().comments[taskId] ?? []
  return comments
    .filter((comment) => comment.text.trim())
    .toSorted((a, b) => Date.parse(a.createdAt ?? '') - Date.parse(b.createdAt ?? ''))
    .slice(-30)
    .map((comment) => {
      const at = new Date(comment.createdAt ?? '')
      return {
        author: comment.mine ? '나' : comment.author,
        on: Number.isFinite(at.getTime()) ? `${at.getMonth() + 1}월 ${at.getDate()}일` : '',
        text: comment.text.trim()
      }
    })
}
