import React, { useMemo } from 'react'
import { BOT_MASCOT_URLS } from '@/components/bots/bot-mascots'
import { FileText, ListTodo, PenLine } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatMessageList } from '@/components/native-chat/NativeChatMessageList'
import { NativeChatScriptedSurface } from '@/components/native-chat/scripted/NativeChatScriptedSurface'
import {
  NativeChatEventIcon,
  NativeChatEventRow
} from '@/components/native-chat/messages/events/NativeChatEventRow'
import { NativeChatUserBubble } from '@/components/native-chat/messages/rows/NativeChatUserBubble'
import {
  NATIVE_CHAT_INLINE_CHIP,
  NATIVE_CHAT_INLINE_NAME
} from '@/components/native-chat/messages/events/native-chat-inline-chip'
import type { NativeChatTimedRow } from '@/components/native-chat/conversation/slots/native-chat-timed-rows'
import type { NativeChatLiveSession } from '@/components/native-chat/session/terminal/read/native-chat-live-session-contract'
import { BotItemStatusIcon } from '@/components/bots/items/BotItemStatusIcon'
import { openFolderWorkspaceFile } from './work-folder-file-open'
import { workTaskChatId } from './work-task-workspace-owner'
import type { HomeTask } from '@/components/home/home-board'
import { homeLoopFollowUps, type HomeTaskLoop } from '@/components/home/home-task-loop'
import { useTaskAgentProgress } from '@/components/home/home-task-agent-progress'
import { retryTaskAgent } from '@/components/home/home-task-demo-work'
import { homeTaskResultFile } from '@/components/home/home-task-demo-scripts'
import { partialJsonStrings, writtenHeadings } from '@/lib/work-text/partial-json-text'
import { workTextFailureText } from '@/lib/work-text/work-text-failure-text'
import {
  HOME_LOOP_ANSWER_ROW,
  HOME_LOOP_ASKED_ROW,
  HOME_LOOP_MOVED_ROW,
  buildHomeLoopScript,
  buildHomeLoopTranscript,
  homeLoopAnswerText,
  homeLoopEventTimes,
  homeStatusMovedLine
} from '@/components/home/home-task-loop-script'

/**
 * A task's conversation in its workspace's chat tab, on the chat's own surface, transcript and composer. The
 * agent behind it is scripted (home-task-loop-script); what it asks of me is an item ask, answered in the
 * right sidebar, and the transcript only says that it asked.
 */
export function WorkTaskChat({
  task,
  loop,
  agentName,
  now,
  isVisible,
  isFocusedGroup,
  header,
  onOpenQuestion,
  onSay
}: {
  task: HomeTask
  /** My conversation with the task's agent. */
  loop: HomeTaskLoop
  agentName: string
  now: number
  isVisible: boolean
  isFocusedGroup: boolean
  header?: React.ReactNode
  onOpenQuestion: () => void
  onSay: (text: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const tabId = workTaskChatId(task.id)
  const working = task.loop === 'working' && !loop.failed
  const progress = useTaskAgentProgress((state) => state[task.id])
  // What the step being written holds so far, in the shape it will have: the plan's lines, or the document's
  // file with the sections it has. It stands where the written step will stand.
  const writing = useMemo(() => {
    if (!progress) {
      return null
    }
    if (progress.step === 'plan') {
      const steps = partialJsonStrings(progress.raw, 'steps')
      return {
        id: 'loop-plan',
        at: loop.startedAt + 2,
        text: steps.map((step, index) => `${index + 1}. ${step}`).join('\n')
      }
    }
    const [document] = partialJsonStrings(progress.raw, 'document')
    const said = loop.said.findIndex((entry) => entry.at === progress.step)
    return {
      id: said === -1 ? 'loop-draft' : `loop-said-step-${said}`,
      at: (said === -1 ? (loop.answer?.at ?? loop.startedAt) : loop.said[said].at) + 3,
      text:
        document === undefined
          ? ''
          : [`**${homeTaskResultFile(task.title)}**`, ...writtenHeadings(document)].join('\n- ')
    }
  }, [progress, loop, task.title])
  const built = useMemo(() => buildHomeLoopTranscript(t, task, loop, now), [t, task, loop, now])
  const session = useMemo<NativeChatLiveSession>(
    () => ({
      messages: [
        ...built,
        // Once the step is written its own message has this id: the one being written gives way.
        ...(writing?.text && !built.some((entry) => entry.id === writing.id)
          ? [
              {
                id: writing.id,
                role: 'assistant' as const,
                source: 'transcript' as const,
                timestamp: writing.at,
                blocks: [{ type: 'text' as const, text: writing.text }]
              }
            ]
          : [])
      ],
      // The transcript needs a provider to parse rows as; none is named on screen.
      agent: 'claude',
      sessionId: tabId,
      status: 'ready',
      readPhase: 'ready',
      hasMore: false,
      loadingEarlier: false,
      olderHistoryGeneration: 0,
      loadEarlier: async () => 'exhausted'
    }),
    [built, tabId, writing]
  )
  const timedRows = useMemo<NativeChatTimedRow[]>(() => {
    const times = homeLoopEventTimes(loop, now)
    const rows: NativeChatTimedRow[] = []
    // A conversation I opened by writing a line moved no status.
    if (times[HOME_LOOP_MOVED_ROW] !== undefined) {
      rows.push({
        key: HOME_LOOP_MOVED_ROW,
        at: times[HOME_LOOP_MOVED_ROW],
        node: (
          <div data-work-chat-moved="">
            <NativeChatEventRow
              // Whose act the line is: a line with no subject under the agent's turn read as the agent's.
              icon={
                <span className="flex size-4 items-center justify-center rounded-full bg-chat-foreground/[0.12] text-[10px] leading-none font-medium text-chat-foreground">
                  {t('home.activity.me', 'I')}
                </span>
              }
              timestamp={times[HOME_LOOP_MOVED_ROW]}
            >
              {homeStatusMovedLine(t, task.title, 'inProgress')}
            </NativeChatEventRow>
          </div>
        )
      })
    }
    if (progress && progress.files.length > 0) {
      rows.push({
        key: 'loop-reading',
        at: (writing?.at ?? loop.startedAt) - 1,
        node: (
          <div data-work-chat-reading="">
            <NativeChatEventRow
              icon={
                <NativeChatEventIcon badge="running">
                  <FileText className="size-3.5" aria-hidden />
                </NativeChatEventIcon>
              }
            >
              <span className="min-w-0 truncate">{progress.files.join(', ')}</span>
            </NativeChatEventRow>
          </div>
        )
      })
    }
    if (loop.failed) {
      const { step } = loop.failed
      rows.push({
        key: 'loop-failed',
        at:
          (step === 'plan' ? loop.startedAt : step === 'result' ? (loop.answer?.at ?? 0) : step) +
          4,
        node: (
          <div data-work-chat-failed={loop.failed.kind}>
            <NativeChatEventRow
              icon={
                <NativeChatEventIcon badge="failed">
                  <PenLine className="size-3.5" aria-hidden />
                </NativeChatEventIcon>
              }
            >
              <span className="min-w-0">
                {workTextFailureText(t, loop.failed.kind, step === 'plan' ? 'plan' : 'document')}
              </span>
              {/* What failed the check, as it was written: the phrase itself, not a sentence about it. */}
              {loop.failed.quote ? (
                <q
                  className={`${NATIVE_CHAT_INLINE_NAME} min-w-0 truncate`}
                  data-work-chat-failed-quote=""
                >
                  {loop.failed.quote}
                </q>
              ) : null}
              <button
                type="button"
                className={`${NATIVE_CHAT_INLINE_CHIP} flex-none`}
                onClick={() => retryTaskAgent(task.id)}
              >
                {t('taskLoop.chat.retry', 'Try again')}
              </button>
            </NativeChatEventRow>
          </div>
        )
      })
    }
    const question = buildHomeLoopScript(t, task, loop).question
    const chip = (answered: boolean): React.JSX.Element => (
      <button
        type="button"
        className={`${NATIVE_CHAT_INLINE_CHIP} max-w-full flex-none`}
        onClick={onOpenQuestion}
      >
        <BotItemStatusIcon status={answered ? 'done' : 'needs_you'} />
        {/* The item's words here are the question: the task's title read as if it were the question. */}
        <span className="min-w-0 truncate">{question}</span>
      </button>
    )
    if (times[HOME_LOOP_ASKED_ROW] !== undefined) {
      const [before, after] = t('taskLoop.chat.asked', 'Asked you about {{items}}', {
        items: '\u0000'
      }).split('\u0000')
      rows.push({
        key: HOME_LOOP_ASKED_ROW,
        at: times[HOME_LOOP_ASKED_ROW],
        node: (
          <div data-work-chat-asked="">
            <NativeChatEventRow
              icon={<ListTodo className="size-3.5" aria-hidden />}
              timestamp={times[HOME_LOOP_ASKED_ROW]}
            >
              {before ? <span className="shrink-0">{before.trim()}</span> : null}
              {chip(loop.answer !== undefined)}
              {after ? <span className="shrink-0">{after.trim()}</span> : null}
            </NativeChatEventRow>
          </div>
        )
      })
    }
    if (loop.answer) {
      rows.push({
        key: HOME_LOOP_ANSWER_ROW,
        at: loop.answer.at,
        node: (
          // My answer to an item's question: my own message, headed by the item, as the chat draws it.
          <div className="mt-3.5 flex flex-col items-end gap-1" data-work-chat-answer="">
            <NativeChatUserBubble className="flex flex-col items-start gap-1.5">
              {chip(true)}
              <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {homeLoopAnswerText(buildHomeLoopScript(t, task, loop), loop)}
              </div>
            </NativeChatUserBubble>
          </div>
        )
      })
    }
    return rows
  }, [loop, task, now, t, onOpenQuestion, progress, writing])
  return (
    <NativeChatScriptedSurface
      id={tabId}
      working={working}
      conversationShown={session.messages.length > 0}
      isVisible={isVisible}
      isFocusedGroup={isFocusedGroup}
      header={header}
      // While the agent's question waits, a line written here answers it: the input says so as the answer box did.
      placeholder={
        task.loop === 'question' && !loop.answer
          ? t('bots.items.comment.replyOrPick', 'Reply or pick an option')
          : t('home.chat.placeholder', 'Message')
      }
      onSend={onSay}
      onOpenFile={openFolderWorkspaceFile}
      data-work-chat={task.id}
    >
      {(messageListRef) => (
        <NativeChatMessageList
          ref={messageListRef}
          session={session}
          isWorking={working}
          workingStartedAt={homeLoopFollowUps(loop).at(-1)?.at ?? loop.answer?.at ?? loop.startedAt}
          expandSignal={false}
          timedRows={timedRows}
          // The task agent's picture, as the item panel draws it (homeTasksBot): one mark for one agent.
          turnBot={{
            name: agentName,
            src: BOT_MASCOT_URLS.B1,
            fallback: agentName.charAt(0)
          }}
        />
      )}
    </NativeChatScriptedSurface>
  )
}
