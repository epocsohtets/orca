import type { Translate } from '@/i18n/use-translate'
import type { HomeBoardState, HomeTask } from './home-board'
import type { HomeActivity } from './home-board-activity-mock'
import { HOME_LOOP_SECOND_WORK_MS } from './home-task-loop'
import { buildHomeLoopScript, homeLoopAnswerText } from './home-task-loop-script'

/** A moment as the log's day (0 today, -1 yesterday) and its minute of that day. */
function logTime(at: number): { day: number; at: number } {
  const when = new Date(at)
  const midnight = new Date(at).setHours(0, 0, 0, 0)
  const today = new Date().setHours(0, 0, 0, 0)
  return {
    day: Math.round((midnight - today) / 86_400_000),
    at: when.getHours() * 60 + when.getMinutes()
  }
}

/** What happened on the tasks I started with an agent today, newest first: its result, my answer, my start. */
export function buildHomeLoopActivity(
  t: Translate,
  args: {
    board: Pick<HomeBoardState, 'loops' | 'inax'>
    tasks: readonly HomeTask[]
    me: string
    agent: string
  }
): HomeActivity[] {
  return Object.entries(args.board.loops).flatMap(([taskId, loop]): HomeActivity[] => {
    const task = args.tasks.find((entry) => entry.id === taskId)
    // A conversation I opened by writing a line started nothing.
    if (!task || loop.chatOnly) {
      return []
    }
    const script = buildHomeLoopScript(t, task, loop)
    // Each line at the moment it happened: stamping them all "now" put a morning's work at the evening's hour.
    const line = (
      id: string,
      who: string,
      text: string,
      byAgent: boolean,
      at: number
    ): HomeActivity => ({
      id: `loop-${id}-${taskId}`,
      ...logTime(at),
      who,
      text,
      byAgent,
      taskId
    })
    return [
      ...(task.loop === 'result' || task.loop === 'confirmed'
        ? [
            {
              ...line(
                'result',
                args.agent,
                t('taskLoop.activity.result', '· attached the result to “{{title}}”', {
                  title: task.title
                }),
                true,
                (loop.answer?.at ?? loop.startedAt) + HOME_LOOP_SECOND_WORK_MS
              ),
              // Sent for review is work done, not work finished: only Done counts in the tile.
              finished: args.board.inax[taskId]?.status === 'done',
              confirmed: task.loop === 'confirmed'
            }
          ]
        : []),
      ...(loop.answer
        ? [
            line(
              'answer',
              args.me,
              t('home.activity.answered', 'answered: {{choice}}', {
                choice: homeLoopAnswerText(script, loop)
              }),
              false,
              loop.answer.at
            )
          ]
        : []),
      line(
        'start',
        args.me,
        t('taskLoop.activity.started', '· started the task “{{title}}” with an agent', {
          title: task.title
        }),
        false,
        loop.startedAt
      )
    ]
  })
}
