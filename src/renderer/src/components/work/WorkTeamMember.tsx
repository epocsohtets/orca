import React, { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { HOME_META_CLASS, HomeAvatar, HomeChip } from '@/components/home/HomeCard'
import { HomeTaskItem } from '@/components/home/HomeItemsPanel'
import type { HomeProjectId } from '@/components/home/home-board'
import type { HomeProject } from '@/components/home/home-board-mock'
import { inaxBoardColumns } from '@/lib/inax/inax-status-map'
import { loadInaxComments } from '@/lib/inax/inax-store'
import { loadInaxMemberTasks } from '@/lib/inax/inax-team-store'
import type { InaxTeamMember } from '../../../../shared/inax/inax-types'
import { WorkBoard } from './WorkBoard'
import { WORK_DONE_SHOWN_MS, useTeamMemberHomeTasks, useWorkTeamView } from './work-team-view'

/** One member's 업무 as their board, read only; a card opens in the item panel beside it. */
export function WorkTeamMember({
  organizationId,
  organizationName,
  member,
  projects
}: {
  organizationId: string
  organizationName: string
  member: InaxTeamMember
  projects: Record<HomeProjectId, HomeProject>
}): React.JSX.Element {
  const t = useTranslate()
  const taskId = useWorkTeamView((state) => state.taskId)
  const tasks = useTeamMemberHomeTasks()?.tasks ?? []
  useEffect(() => {
    void loadInaxMemberTasks(organizationId, member.membershipId)
  }, [organizationId, member.membershipId])
  useEffect(() => {
    if (taskId) {
      void loadInaxComments(taskId)
    }
  }, [taskId])
  const open = tasks.find((task) => task.id === taskId)
  // Read once per mount, as the board's own page does.
  const [now] = useState(() => Date.now())
  const oldDone = new Set(
    tasks.flatMap((task) =>
      task.done && task.updatedAt !== undefined && task.updatedAt < now - WORK_DONE_SHOWN_MS
        ? [task.id]
        : []
    )
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-work-team-member-board={member.membershipId}>
      <div className="flex shrink-0 flex-col items-start gap-1 px-(--rail-page-gutter) pt-4">
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          className="-ml-2"
          data-work-team-back=""
          onClick={() => useWorkTeamView.setState({ member: null, taskId: null })}
        >
          <ChevronLeft />
          {organizationName}
        </Button>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <HomeAvatar name={member.name} />
          <h2 className="text-xl leading-7 font-semibold text-foreground">{member.name}</h2>
          {member.position ? <span className={HOME_META_CLASS}>{member.position}</span> : null}
          {member.leader ? <HomeChip>{t('work.team.leader', 'Leader')}</HomeChip> : null}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <WorkBoard
          tasks={tasks}
          projects={projects}
          readOnly
          openId={open?.id ?? null}
          onOpen={(id) => useWorkTeamView.setState({ taskId: id })}
          onMove={() => {}}
          onStart={() => {}}
          agentOf={() => undefined}
          folded={oldDone}
          columns={inaxBoardColumns(
            t,
            tasks.flatMap((task) => (task.inaxStatus ? [task.inaxStatus] : []))
          )}
        />
        {open ? <HomeTaskItem taskId={open.id} readOnly /> : null}
      </div>
    </div>
  )
}
