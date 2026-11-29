import React, { useEffect } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageBand } from '@/components/rail-page/RailPageHeader'
import { DemoMenu } from '@/components/task-page/inax/InaxDemoNote'
import {
  openInaxTask,
  useInaxSourceSelection
} from '@/components/task-page/inax/inax-source-selection'
import { MeetingViewerRadioGroup } from '@/components/meetings/MeetingViewerMenu'
import { MAKO } from '@/components/meetings/meeting-people'
import { signInInaxMock } from '@/lib/inax-mock-account'
import { loadInaxComments, loadInaxTasks, moveInaxTask, useInaxStore } from '@/lib/inax/inax-store'
import { InaxErrorLine } from '@/components/integrations/task-trackers/inax-error-line'
import { inaxBoardColumns, workStatusOf } from '@/lib/inax/inax-status-map'
import { homeStatusMovedLine } from '@/components/home/home-task-loop-script'
import { INAX_STATUSES } from '@/components/home/home-task-loop'
import { toast } from 'sonner'
import { useHomeBoard } from '@/components/home/use-home-board'
import { resetSample } from '@/components/home/home-sample-reset'
import { setHomeTaskStatus, startHomeLoop } from '@/components/home/home-board-actions'
import type { HomeTask } from '@/components/home/home-board'
import { WorkBoard } from './WorkBoard'
import { openInaxSignIn } from '@/components/integrations/task-trackers/inax-account-pointer'
import { HomeTaskItem } from '@/components/home/HomeItemsPanel'

/**
 * Work: the board of my tasks. A task I started with an agent opens its workspace; any other task opens
 * beside the board.
 */
const DONE_SHOWN_MS = 14 * 24 * 60 * 60 * 1000

export function WorkSurface(): React.JSX.Element {
  const t = useTranslate()
  const taskId = useInaxSourceSelection((state) => state.taskId)
  const { view, viewerId, projects, signedIn, real, now } = useHomeBoard()
  const own = real || viewerId === MAKO
  const inaxError = useInaxStore((state) => state.error)
  const inaxTasks = useInaxStore((state) => state.tasks)
  // inAX gives every task I ever finished; the 완료 column shows the last two weeks and folds the rest.
  const oldDone = new Set(
    (inaxTasks ?? []).flatMap((entry) =>
      entry.status === 'DONE' &&
      entry.updatedAt &&
      Date.parse(entry.updatedAt) < now - DONE_SHOWN_MS
        ? [entry.id]
        : []
    )
  )
  useEffect(() => {
    // Opening the board reads inAX again: a change made on inAX's own site shows here.
    if (real) {
      void loadInaxTasks()
    }
  }, [real])
  // A follow-up task of a meeting that is someone else's opens too, as its panel beside the board.
  const task = [...view.boardTasks, ...view.otherTasks].find((entry) => entry.id === taskId)
  const openTaskId = task?.id ?? null
  useEffect(() => {
    if (real && openTaskId) {
      void loadInaxComments(openTaskId)
    }
  }, [real, openTaskId])
  useEffect(() => {
    if (taskId !== null && !task && signedIn) {
      useInaxSourceSelection.setState({ taskId: null })
    }
  }, [taskId, task, signedIn])
  const title = t('appRail.work', 'Work')
  const demo = (
    <DemoMenu>
      <MeetingViewerRadioGroup />
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={resetSample}>
        {t('home.preview.reset', 'Start over')}
      </DropdownMenuItem>
    </DemoMenu>
  )
  const start = (target: HomeTask): void => {
    startHomeLoop(target.id, target.title, target.status)
    openInaxTask(target.id)
  }

  if (!signedIn) {
    return (
      <>
        <RailPageBand>
          <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">
            {title}
          </h1>
          <DemoMenu>
            <DropdownMenuItem onSelect={signInInaxMock}>
              {t('inax.demo.showSample', 'Show sample tasks')}
            </DropdownMenuItem>
          </DemoMenu>
        </RailPageBand>
        <div className="flex flex-col items-start gap-3 p-6">
          <p className="text-sm text-foreground">
            {t('taskLoop.gate.line', 'Sign in to inAX and your tasks appear here.')}
          </p>
          <Button type="button" size="sm" data-inax-sign-in="" onClick={openInaxSignIn}>
            {t('auto.components.settings.inaxAccount.signIn', 'Sign in with inAX')}
          </Button>
        </div>
      </>
    )
  }

  // A colleague opens 마코's task to read it: the same panel, with nothing to answer or write.
  const panel = task ? <HomeTaskItem taskId={task.id} readOnly={!own} /> : null

  return (
    <>
      <RailPageBand data-work-page={task ? 'task' : 'board'}>
        <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight">{title}</h1>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {t('auto.components.TaskPage.inaxSource', 'inAX')}
        </span>
        {real ? inaxError ? <InaxErrorLine error={inaxError} /> : null : demo}
      </RailPageBand>
      <div className="flex min-h-0 flex-1">
        <WorkBoard
          tasks={view.boardTasks}
          projects={projects}
          readOnly={!own}
          openId={task?.id ?? null}
          onOpen={openInaxTask}
          onMove={(id, column) => {
            const title = view.boardTasks.find((entry) => entry.id === id)?.title
            if (real) {
              void moveInaxTask(id, column).then((moved) => {
                const status = workStatusOf(column)
                if (moved && title && status) {
                  toast.success(homeStatusMovedLine(t, title, status))
                }
              })
              return
            }
            const status = INAX_STATUSES.find((entry) => entry === column)
            if (status) {
              setHomeTaskStatus(id, status, title)
            }
          }}
          onStart={start}
          folded={real ? oldDone : undefined}
          columns={
            real
              ? inaxBoardColumns(
                  t,
                  view.boardTasks.flatMap((entry) => (entry.inaxStatus ? [entry.inaxStatus] : []))
                )
              : undefined
          }
        />
        {panel}
      </div>
    </>
  )
}

export default function WorkPage(): React.JSX.Element {
  const t = useTranslate()
  return (
    <RailPage as="main" aria-label={t('appRail.work', 'Work')}>
      <WorkSurface />
    </RailPage>
  )
}
