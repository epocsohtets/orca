import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { activateAndRevealFolderWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { openRoomTab } from '@/lib/bot-group-catalog'
import { ensureSampleFolderWorkspace } from '@/components/work/work-task-workspace'
import { isParticipant } from '@/components/meetings/meeting-rules'
import { useMeetings } from '@/components/meetings/meetings-store'
import { useInaxStore } from '@/lib/inax/inax-store'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { SIDEBAR_CHAT_CONVERSATIONS, type SidebarChatConversation } from './sidebar-chat-mock-data'

// shortcut: a sample conversation is a room tab (Orca's chat tab with no provider session behind it) in a
// folder workspace of its own, as a task's is; open a real messaging session there when messaging exists.
const CHAT_ROOM_PREFIX = 'chat:'
const SAMPLE_CHAT_FOLDER = 'orca-sample-chats'

/** The meeting agent's conversation with the person looking. */
export const MEETING_AGENT_CHAT_ID = 'meeting-agent'

export function chatRoomId(chatId: string): string {
  return `${CHAT_ROOM_PREFIX}${chatId}`
}

/** The conversation a room tab holds; null for a task's or a bot group's room. */
export function chatIdOfRoom(roomId: string): string | null {
  return roomId.startsWith(CHAT_ROOM_PREFIX) ? roomId.slice(CHAT_ROOM_PREFIX.length) : null
}

/** Signed in to real inAX, no sample chat or message anywhere; signed out, the sample (as the meetings). */
export function sampleChats(
  connection: string = useInaxStore.getState().connection
): SidebarChatConversation[] {
  return connection === 'signedIn' ? [] : SIDEBAR_CHAT_CONVERSATIONS
}

export function chatConversation(chatId: string | null): SidebarChatConversation | undefined {
  return sampleChats().find(({ id }) => id === chatId)
}

/** The person a direct message is with. */
export function chatPartnerId(conversation: SidebarChatConversation): string | undefined {
  return conversation.kind === 'dm' ? conversation.memberIds.at(-1) : undefined
}

function chatTitle(chatId: string): string {
  return chatId === MEETING_AGENT_CHAT_ID
    ? translate('meetings.bot.name', 'Meeting agent')
    : (chatConversation(chatId)?.name ?? chatId)
}

/** A person's panel opens only with something in it: a meeting held with them. */
function opensPanel(chatId: string): boolean {
  const conversation = chatConversation(chatId)
  const partner = conversation ? chatPartnerId(conversation) : undefined
  if (!partner) {
    return true
  }
  const { meetings, viewerId } = useMeetings.getState()
  return meetings.some(
    (meeting) => isParticipant(meeting, partner) && isParticipant(meeting, viewerId)
  )
}

const opening = new Map<string, Promise<string | null>>()

/** Opens a conversation as its tab in its own workspace, with its panel on the right. */
export async function openChatConversation(chatId: string): Promise<void> {
  const title = chatTitle(chatId)
  let pending = opening.get(chatId)
  if (!pending) {
    pending = ensureSampleFolderWorkspace({
      sampleFolder: SAMPLE_CHAT_FOLDER,
      name: chatId,
      title,
      groupName: translate('sidebarChat.section.title', 'Chat')
    })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error))
        return null
      })
      .finally(() => opening.delete(chatId))
    opening.set(chatId, pending)
  }
  const workspaceId = await pending
  if (!workspaceId) {
    return
  }
  const outcome = activateAndRevealFolderWorkspaceWithOutcome(workspaceId, {
    // The conversation is the workspace's surface: no terminal is made for it.
    providesInitialSurface: true
  })
  if ('refused' in outcome) {
    return
  }
  openRoomTab(folderWorkspaceKey(workspaceId), LOCAL_EXECUTION_HOST_ID, chatRoomId(chatId), title)
  const state = useAppStore.getState()
  state.setRightSidebarTab('bot-activity')
  state.setRightSidebarOpen(opensPanel(chatId))
}

/** The conversation in front, for the sidebar's selected row. */
export function selectActiveChatId(state: AppState): string | null {
  const tab = selectFrontTab(state)
  return tab?.contentType === 'room' ? chatIdOfRoom(tab.entityId) : null
}

/** The conversation a workspace holds; null for every other workspace. */
export function selectChatIdOfWorkspace(
  state: AppState,
  workspaceKey: string | null
): string | null {
  for (const tab of workspaceKey ? (state.unifiedTabsByWorktree[workspaceKey] ?? []) : []) {
    const chatId = tab.contentType === 'room' ? chatIdOfRoom(tab.entityId) : null
    if (chatId) {
      return chatId
    }
  }
  return null
}

export function useChatIdOfWorkspace(workspaceKey: string | null): string | null {
  return useAppStore((state) => selectChatIdOfWorkspace(state, workspaceKey))
}
