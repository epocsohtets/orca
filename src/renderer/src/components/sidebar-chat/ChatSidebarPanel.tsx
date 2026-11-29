import React, { useMemo } from 'react'
import { Bot, CalendarClock, FileText } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { BotPanelSection } from '@/components/bots/BotPanelSection'
import { BotPanelRow } from '@/components/bots/BotPanelRow'
import { BotItemStatusIcon } from '@/components/bots/items/BotItemStatusIcon'
import { openMeeting, openMeetingTask } from '@/components/meetings/meeting-navigation'
import { MEETING_PEOPLE, personName } from '@/components/meetings/meeting-people'
import { botItemsFor, isParticipant } from '@/components/meetings/meeting-rules'
import type { MeetingTaskStatus } from '@/components/meetings/meeting-types'
import { useMeetings } from '@/components/meetings/meetings-store'
import type { BotItemStatus } from '../../../../shared/bots/bot-items'
import { SidebarChatAvatar } from './SidebarChatAvatar'
import { SIDEBAR_CHAT_SELF } from './sidebar-chat-mock-data'
import {
  MEETING_AGENT_CHAT_ID,
  chatConversation,
  chatPartnerId,
  useChatIdOfWorkspace
} from './chat-workspace'

const TASK_STATUS: Record<MeetingTaskStatus, BotItemStatus> = {
  todo: 'planned',
  inProgress: 'working',
  done: 'done'
}

/** The right panel of an open conversation: whom it is with, as a bot's Home tab is about its bot. */
export default function ChatSidebarPanel(): React.JSX.Element | null {
  const t = useTranslate()
  const chatId = useChatIdOfWorkspace(useAppStore((state) => state.activeWorkspaceKey))
  if (chatId === MEETING_AGENT_CHAT_ID) {
    return <MeetingAgentPanel />
  }
  const conversation = chatConversation(chatId)
  if (!conversation) {
    return null
  }
  const partnerId = chatPartnerId(conversation)
  return (
    <ChatPanelFrame
      avatar={
        <SidebarChatAvatar
          name={conversation.name}
          kind={conversation.kind}
          presence={conversation.presence}
          presenceLabel={
            conversation.presence
              ? {
                  online: t('sidebarChat.presence.online', 'Online'),
                  away: t('sidebarChat.presence.away', 'Away'),
                  offline: t('sidebarChat.presence.offline', 'Offline')
                }[conversation.presence]
              : undefined
          }
          className="size-9 rounded-[9px] text-sm"
        />
      }
      name={conversation.name}
      line={MEETING_PEOPLE.find((person) => person.id === partnerId)?.role}
    >
      {partnerId ? (
        <SharedMeetings personId={partnerId} />
      ) : (
        <Members ids={conversation.memberIds} />
      )}
    </ChatPanelFrame>
  )
}

/** The top of a bot's Home tab, for whoever the conversation is with. */
function ChatPanelFrame({
  avatar,
  name,
  line,
  children
}: {
  avatar: React.ReactNode
  name: string
  line?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="@container scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto py-3 pr-2 pl-3.5 outline-none">
      <div className="flex items-center gap-2.5 px-2 pt-1 pb-1">
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm leading-5 font-semibold">{name}</div>
          {line ? <div className="truncate text-xs text-muted-foreground">{line}</div> : null}
        </div>
      </div>
      {children}
    </div>
  )
}

function SharedMeetings({ personId }: { personId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const viewerId = useMeetings((state) => state.viewerId)
  const all = useMeetings((state) => state.meetings)
  const meetings = useMemo(
    () =>
      all
        .filter((meeting) => isParticipant(meeting, personId) && isParticipant(meeting, viewerId))
        .sort((a, b) => b.startsAt - a.startsAt),
    [all, personId, viewerId]
  )
  return meetings.length > 0 ? (
    <BotPanelSection title={t('meetings.title', 'Meetings')}>
      {meetings.map((meeting) => (
        <BotPanelRow
          key={meeting.id}
          icon={<CalendarClock className="size-3.5" />}
          title={meeting.title}
          onOpen={() => openMeeting(meeting.id)}
        />
      ))}
    </BotPanelSection>
  ) : null
}

function Members({ ids }: { ids: readonly string[] }): React.JSX.Element {
  const t = useTranslate()
  const viewerId = useMeetings((state) => state.viewerId)
  return (
    <BotPanelSection title={t('sidebarChat.panel.members', 'Members')}>
      {ids.map((id) => {
        // As the conversation calls the one looking.
        const name = id === viewerId ? SIDEBAR_CHAT_SELF : personName(id)
        return (
          <BotPanelRow
            key={id}
            icon={<SidebarChatAvatar name={name} kind="dm" className="size-5 rounded text-3xs" />}
            title={name}
          />
        )
      })}
    </BotPanelSection>
  )
}

function MeetingAgentPanel(): React.JSX.Element {
  const t = useTranslate()
  const viewerId = useMeetings((state) => state.viewerId)
  const meetings = useMeetings((state) => state.meetings)
  const tasks = useMeetings((state) => state.tasks)
  const items = useMemo(() => botItemsFor(viewerId, meetings, tasks), [viewerId, meetings, tasks])
  const sent = items.filter((item) => item.kind !== 'assigned').toReversed()
  const sentIds = new Set(sent.map((item) => item.meeting.id))
  const mine = tasks.filter((task) => task.assigneeId === viewerId && sentIds.has(task.meetingId))
  const name = t('meetings.bot.name', 'Meeting agent')
  return (
    <ChatPanelFrame
      avatar={
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] border border-border bg-background text-muted-foreground">
          <Bot aria-hidden className="size-4" />
        </span>
      }
      name={name}
    >
      <BotPanelSection title={t('meetings.minutes.card', 'Minutes')}>
        {sent.map((item) => (
          <BotPanelRow
            key={item.key}
            icon={<FileText className="size-3.5" />}
            title={item.meeting.title}
            onOpen={() => openMeeting(item.meeting.id)}
          />
        ))}
      </BotPanelSection>
      <BotPanelSection title={t('home.tasks.title', 'My work')}>
        {mine.map((task) => (
          <BotPanelRow
            key={task.id}
            icon={<BotItemStatusIcon status={TASK_STATUS[task.status]} />}
            title={task.title}
            onOpen={() => openMeetingTask(task.id)}
          />
        ))}
      </BotPanelSection>
    </ChatPanelFrame>
  )
}
