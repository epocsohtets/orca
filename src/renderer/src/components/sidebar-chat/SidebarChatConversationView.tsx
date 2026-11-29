import React, { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatScriptedSurface } from '@/components/native-chat/scripted/NativeChatScriptedSurface'
import { NativeChatTranscriptColumn } from '@/components/native-chat/NativeChatTranscriptColumn'
import { ChatMeetingLinks } from '@/components/meetings/ChatMeetingLinks'
import { MeetingWhisperLine } from '@/components/meetings/MeetingWhisperLine'
import { personName } from '@/components/meetings/meeting-people'
import { whisperFor } from '@/components/meetings/meeting-whisper'
import { scenarioNow, useMeetings } from '@/components/meetings/meetings-store'
import { SidebarChatAvatar } from './SidebarChatAvatar'
import {
  SIDEBAR_CHAT_SELF,
  chatAuthorId,
  sendSidebarChatMessage,
  useSidebarChatSent,
  type SidebarChatConversation
} from './sidebar-chat-mock-data'

/** A sample DM or group as its room tab's content, on the chat's own surface, transcript and composer. */
export function SidebarChatConversationView({
  conversation,
  header,
  isVisible,
  isFocusedGroup
}: {
  conversation: SidebarChatConversation
  header: React.ReactNode
  isVisible: boolean
  isFocusedGroup: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const sent = useSidebarChatSent((state) => state.sent[conversation.id])
  const viewerId = useMeetings((state) => state.viewerId)
  const dismissed = useMeetings((state) =>
    state.whisperDismissed.includes(`${viewerId}:${conversation.id}`)
  )
  const handled = useMeetings((state) => state.whisperHandled)
  // Read once per open: the question is about the day this conversation is being read on.
  const [now] = useState(scenarioNow)
  const messages = [...conversation.messages, ...(sent ?? [])]
  const whisper = whisperFor({
    lines: messages.map((message) => ({
      id: message.id,
      authorId: chatAuthorId(message),
      text: message.text
    })),
    viewerId,
    dismissed,
    handledMessageIds: handled
      .filter((key) => key.startsWith(`${conversation.id}:`))
      .map((key) => key.slice(conversation.id.length + 1)),
    now
  })
  const isGroup = conversation.kind === 'group'
  const send = (text: string): void => {
    sendSidebarChatMessage(conversation.id, {
      author: personName(viewerId),
      authorId: viewerId,
      time: t('sidebarChat.conversation.now', 'Now'),
      text
    })
  }

  return (
    <div
      data-sidebar-chat-conversation={conversation.id}
      className="flex h-full min-h-0 w-full min-w-0 flex-col"
    >
      <NativeChatScriptedSurface
        id={`people-chat:${conversation.id}`}
        conversationShown={messages.length > 0}
        isVisible={isVisible}
        isFocusedGroup={isFocusedGroup}
        header={header}
        placeholder={
          isGroup
            ? t('home.chat.placeholderToGroup', 'Message {{name}}', {
                name: `# ${conversation.name}`
              })
            : t('home.chat.placeholderTo', 'Message {{name}}', { name: conversation.name })
        }
        onSend={send}
      >
        {() => (
          // A room of people: each row carries its author's name and face, as Orca's group chat does.
          <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
            <NativeChatTranscriptColumn className="space-y-5 py-6">
              {messages.map((message) => {
                const authorId = chatAuthorId(message)
                // The sample is written from 마코's seat; seen as someone else, "me" is that person.
                const author = authorId === viewerId ? SIDEBAR_CHAT_SELF : personName(authorId)
                return (
                  <React.Fragment key={message.id}>
                    <div className="flex gap-2.5" data-sidebar-chat-message={message.id}>
                      <SidebarChatAvatar name={author} kind="dm" />
                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold">{author}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {message.time}
                          </span>
                        </div>
                        <div className="text-sm break-words whitespace-pre-wrap">
                          {message.text}
                        </div>
                      </div>
                    </div>
                    {whisper?.messageId === message.id ? (
                      <MeetingWhisperLine conversation={conversation} whisper={whisper} />
                    ) : null}
                  </React.Fragment>
                )
              })}
              <ChatMeetingLinks conversationId={conversation.id} />
            </NativeChatTranscriptColumn>
          </div>
        )}
      </NativeChatScriptedSurface>
    </div>
  )
}
