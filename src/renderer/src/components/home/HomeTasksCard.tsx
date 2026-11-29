import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { TabsContent } from '@/components/ui/tabs'
import {
  HOME_META_CLASS,
  HomeAvatar,
  HomeCard,
  HomeRow,
  HomeStateIcon,
  useHomeChipWords
} from './HomeCard'
import type { Translate } from '@/i18n/use-translate'
import {
  homeBoardList,
  homeShownTasks,
  homeTaskStartable,
  homeTaskTab,
  sortHomeTasks,
  type HomeProjectId,
  type HomeTask,
  type HomeTaskTab
} from './home-board'
import type { HomeProject } from './home-board-mock'

const TABS: HomeTaskTab[] = ['today', 'waiting', 'late', 'done']
/** Home shows what needs me today; the whole list is the board's. */
const SHOWN_ROWS = 8

function isTaskTab(value: string): value is HomeTaskTab {
  return TABS.some((tab) => tab === value)
}

export function homeTaskTabLabels(t: Translate): Record<HomeTaskTab, string> {
  return {
    today: t('home.tasks.today', 'Remaining'),
    waiting: t('home.tasks.waiting', 'Needs me'),
    late: t('home.tasks.late', 'Late'),
    done: t('home.tasks.done', 'Done')
  }
}

/** My work: what is mine today, with who has each task right now. A row opens in the panel beside it. */
export function HomeTasksCard({
  tasks,
  boardTasks,
  projects,
  tab,
  onTabChange,
  onStart,
  onOpenTask,
  onOpenTaskList
}: {
  tasks: readonly HomeTask[]
  /** The board's tasks: 「모두 보기 N」 counts what the board shows for the tab. */
  boardTasks: readonly HomeTask[]
  projects: Record<HomeProjectId, HomeProject>
  tab: HomeTaskTab
  onTabChange: (tab: HomeTaskTab) => void
  /** Hands a task of mine that is not started to an agent. */
  onStart: (task: HomeTask) => void
  /** Opens the row's 업무 in the panel beside the board. */
  onOpenTask: (taskId: string) => void
  onOpenTaskList: (tab: HomeTaskTab) => void
}): React.JSX.Element {
  const t = useTranslate()
  const labels = homeTaskTabLabels(t)
  const chips = useHomeChipWords()
  const byTab = (key: HomeTaskTab): HomeTask[] =>
    sortHomeTasks(tasks.filter((task) => homeTaskTab(task).includes(key)))
  const inTab = byTab(tab)
  const shown = homeShownTasks(inTab, tab, SHOWN_ROWS)
  const allCount = homeBoardList(boardTasks, tab).length
  return (
    <HomeCard
      title={t('home.tasks.title', 'My work')}
      data-home-card="tasks"
      tabs={{
        label: t('home.tasks.title', 'My work'),
        value: tab,
        onValueChange: (value) => {
          if (isTaskTab(value)) {
            onTabChange(value)
          }
        },
        items: TABS.map((key) => ({
          value: key,
          label: labels[key],
          count: byTab(key).length,
          data: { 'data-home-tab': key }
        }))
      }}
      action={
        // A very narrow card leaves the list to the rail's 업무, so its tabs keep their names. Why the span: the
        // button's own `inline-flex` wins over the container rule that hides it. Only while the list holds more
        // than the card shows: 「내 확인 필요 1」 beside 「모두 보기 0」 (the 정리 row is not a 업무) said two counts.
        allCount > shown.length ? (
          <span className="@max-[20rem]/home-card:hidden">
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              data-home-tasks-all=""
              onClick={() => onOpenTaskList(tab)}
            >
              {t('home.activity.all', 'View all {{count}}', { count: allCount })}
            </Button>
          </span>
        ) : null
      }
    >
      <TabsContent value={tab}>
        <ul className="mx-4">
          {shown.map((task) => {
            const waiting = task.who === 'waiting'
            // Every row opens its 업무 in the panel beside the board, where what it asks of me is answered.
            const go = (): void => onOpenTask(task.id)
            return (
              <HomeRow
                key={task.id}
                data-home-task={task.id}
                icon={<HomeStateIcon state={task.done ? 'done' : task.who} />}
                title={task.title}
                tip={task.whoLabel}
                chip={task.who && !task.done ? chips[task.who] : undefined}
                project={task.project ? projects[task.project] : undefined}
                context={task.orgTask}
                people={
                  // Who sent the mail it came from, as a mail list shows a sender, in the 조직과제 column.
                  task.from && !task.orgTask ? (
                    <span className="@max-[40rem]/home-card:hidden">
                      <span className="flex w-[140px] items-center gap-1.5" data-home-task-from="">
                        <HomeAvatar name={task.from} />
                        <span className={`truncate ${HOME_META_CLASS}`}>{task.from}</span>
                      </span>
                    </span>
                  ) : undefined
                }
                date={task.dueLabel}
                dateAlert={task.due === 'overdue' && !task.done}
                onClick={go}
                action={
                  // One width for every row's slot, so the date column stays on one line.
                  <span className="flex w-[104px] justify-end @max-[20rem]/home-card:w-auto!">
                    {waiting ? (
                      <Button type="button" variant="outline" size="xs" onClick={go}>
                        {t('home.tasks.answer', 'Answer')}
                      </Button>
                    ) : homeTaskStartable(task) ? (
                      // Shown on the row's hover or focus only (R3); its slot stays, so dates keep their column.
                      <span className="flex opacity-0 group-focus-within/home-row:opacity-100 group-hover/home-row:opacity-100 pointer-coarse:opacity-100 @max-[20rem]/home-card:hidden!">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          data-home-task-start=""
                          onClick={() => onStart(task)}
                        >
                          {t('taskLoop.detail.start', 'Start with an agent')}
                        </Button>
                      </span>
                    ) : null}
                  </span>
                }
              />
            )
          })}
        </ul>
      </TabsContent>
    </HomeCard>
  )
}
