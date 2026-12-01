import React, { useEffect } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useHomeBoard } from '@/components/home/use-home-board'
import {
  answerHomeLoop,
  commentHomeTask,
  sayHomeTask,
  startHomeLoop
} from '@/components/home/home-board-actions'
import { runHomeDemoTaskWork } from '@/components/home/home-task-demo-work'
import { useHomeBoardStore } from '@/components/home/home-board-store'
import { NativeChatPaneHeader } from '@/components/native-chat/pane/actions/NativeChatPaneHeader'
import { ScheduleMeetingFromChatButton } from '@/components/meetings/ScheduleMeetingFromChatButton'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { WorkTaskChat } from './WorkTaskChat'

/** The content of a task's chat tab in its workspace. */
export function WorkTaskTab({
  taskId,
  tab,
  isVisible,
  isFocusedGroup
}: {
  taskId: string
  tab: Tab
  isVisible: boolean
  isFocusedGroup: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const { board, view, now } = useHomeBoard()
  const task = view.boardTasks.find((entry) => entry.id === taskId)
  const loop = board.loops[taskId]
  // A demo task's work lost to a reload between my answer and its result is done again.
  const workDue = loop?.answer !== undefined && loop.work === undefined
  useEffect(() => {
    if (workDue) {
      void runHomeDemoTaskWork(taskId)
    }
  }, [workDue, taskId])
  // "Start over" in the sample takes the conversation away; the tab then shows nothing.
  if (!task || !loop) {
    return null
  }
  return (
    <WorkTaskChat
      task={task}
      loop={loop}
      agentName={t('taskLoop.agent.name', 'Task agent')}
      now={now}
      isVisible={isVisible}
      isFocusedGroup={isFocusedGroup}
      header={
        isVisible ? (
          <NativeChatPaneHeader
            tabId={tab.id}
            worktreeId={tab.worktreeId}
            groupId={tab.groupId}
            nativeChat={{ sessionId: tab.entityId, agent: undefined }}
            focused={isFocusedGroup}
            colorScheme={undefined}
            leading={
              <span className="[font-family:var(--chat-font-family)]">
                <ScheduleMeetingFromChatButton
                  conversationId={null}
                  task={{ id: task.id, title: task.title, orgTask: task.orgTask }}
                />
              </span>
            }
          />
        ) : null
      }
      onOpenQuestion={() => {
        const state = useAppStore.getState()
        state.setRightSidebarTab('bot-activity')
        state.setRightSidebarOpen(true)
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>('[data-work-task-ask] [role="radio"]')?.focus()
        )
      }}
      // While the agent's question waits, a line written here is my answer to it. On an inAX task a chat line
      // stays in the chat: inAX gets only what the item's comment box sends.
      onSay={(text) => {
        if (task.loop === 'question' && !loop.answer) {
          answerHomeLoop(taskId, null, text)
          return
        }
        if (task.inaxStatus) {
          const at = Date.now()
          sayHomeTask(taskId, text, at)
          // A line in the chat of an inAX task nothing was handed over on hands it to its agent, as 에이전트와 시작 does.
          if (loop.chatOnly) {
            startHomeLoop(taskId, task.title, task.status, at)
          }
        } else {
          commentHomeTask(taskId, text)
        }
        // The settlement found no workbook: a line after the file is in picks the work up again.
        if (loop.work && 'file' in loop.work && loop.work.file === null) {
          useHomeBoardStore.setState((state) => ({
            loops: { ...state.loops, [taskId]: { ...state.loops[taskId], work: undefined } }
          }))
        }
      }}
    />
  )
}
