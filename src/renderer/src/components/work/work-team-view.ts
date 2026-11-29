import { useMemo, useState, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useInaxStore } from '@/lib/inax/inax-store'
import { memberTasksKey, useInaxTeam } from '@/lib/inax/inax-team-store'
import { inaxHomeTasks } from '@/components/home/home-inax-tasks'
import { useHomeBoardStore } from '@/components/home/home-board-store'
import type { HomeTask } from '@/components/home/home-board'

/** How long a done task stays in the board's 완료 column before it folds behind 「모두 보기 N」. */
export const WORK_DONE_SHOWN_MS = 14 * 24 * 60 * 60 * 1000

/** The Work page's scope, and in the team scope the member and 업무 open in it. */
export const useWorkTeamView = create<{
  scope: 'mine' | 'team'
  member: string | null
  taskId: string | null
}>(() => ({ scope: 'mine', member: null, taskId: null }))

/** The open member's 업무 as the board draws them, with their name; null when no member is open. */
export function useTeamMemberHomeTasks(): { owner: string; tasks: HomeTask[] } | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const member = useWorkTeamView((state) => (state.scope === 'team' ? state.member : null))
  const team = useInaxTeam((state) => state.team)
  const memberTasks = useInaxTeam((state) => state.memberTasks)
  const comments = useInaxStore((state) => state.comments)
  // The whole board is one small object, read as it is (as useHomeBoard does).
  const board = useSyncExternalStore(useHomeBoardStore.subscribe, useHomeBoardStore.getState)
  // Read once per mount, as the board's own clock is.
  const [today] = useState(() => new Date().setHours(0, 0, 0, 0))
  const organizationId = team?.organizationId
  const person = team?.members.find((entry) => entry.membershipId === member)
  const tasks =
    organizationId && person
      ? memberTasks[memberTasksKey(organizationId, person.membershipId)]
      : undefined
  return useMemo(() => {
    if (!person) {
      return null
    }
    return {
      owner: person.name,
      tasks: inaxHomeTasks(t, intlLocale, {
        tasks: (tasks ?? []).map((task) => ({
          id: task.id,
          title: task.title,
          status: task.status,
          dueDate: task.dueDate,
          updatedAt: task.updatedAt,
          requester: task.requester,
          labels: [],
          organizationTask: null
        })),
        comments,
        board,
        today
      })
    }
  }, [t, intlLocale, person, tasks, comments, board, today])
}
