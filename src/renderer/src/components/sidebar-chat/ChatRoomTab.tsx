import React from 'react'
import { Hash } from 'lucide-react'
import { MeetingAgentMark } from '@/components/meetings/MeetingAgentMark'
import { NativeChatPaneHeader } from '@/components/native-chat/pane/actions/NativeChatPaneHeader'
import { MeetingAgentChat } from '@/components/meetings/MeetingAgentChat'
import { ScheduleMeetingFromChatButton } from '@/components/meetings/ScheduleMeetingFromChatButton'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { MEETING_AGENT_CHAT_ID, chatConversation } from './chat-workspace'
import { SidebarChatConversationView } from './SidebarChatConversationView'

/** A conversation's room tab: the pane's actions over it, as on every chat tab. */
export function ChatRoomTab({
  chatId,
  tab,
  isVisible,
  isFocusedGroup
}: {
  chatId: string
  tab: Tab
  isVisible: boolean
  isFocusedGroup: boolean
}): React.JSX.Element | null {
  const conversation = chatConversation(chatId)
  const header = isVisible ? (
    <NativeChatPaneHeader
      tabId={tab.id}
      worktreeId={tab.worktreeId}
      groupId={tab.groupId}
      nativeChat={{ sessionId: tab.entityId, agent: undefined }}
      focused={isFocusedGroup}
      colorScheme={undefined}
      leading={
        conversation ? (
          // The pane's title bar sets a terminal's monospace; a named action reads in the chat's face.
          <span className="[font-family:var(--chat-font-family)]">
            <ScheduleMeetingFromChatButton conversationId={chatId} />
          </span>
        ) : null
      }
    />
  ) : null
  if (chatId === MEETING_AGENT_CHAT_ID) {
    return (
      <MeetingAgentChat header={header} isVisible={isVisible} isFocusedGroup={isFocusedGroup} />
    )
  }
  return conversation ? (
    <SidebarChatConversationView
      conversation={conversation}
      header={header}
      isVisible={isVisible}
      isFocusedGroup={isFocusedGroup}
    />
  ) : null
}

/** A conversation tab's icon: the person's initial, a group's hash, the agent's glyph. */
export function ChatRoomTabIcon({ chatId }: { chatId: string }): React.JSX.Element {
  const conversation = chatConversation(chatId)
  return !conversation ? (
    <MeetingAgentMark className="size-3 text-[8px] leading-none" />
  ) : (
    <span className="flex size-3 shrink-0 items-center justify-center rounded-[3px] bg-muted text-3xs text-muted-foreground">
      {conversation.kind === 'group' ? (
        <Hash aria-hidden className="size-2.5" />
      ) : (
        conversation.name.charAt(0)
      )}
    </span>
  )
}
