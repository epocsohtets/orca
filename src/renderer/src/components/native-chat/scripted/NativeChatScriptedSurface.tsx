import React, { useMemo, useRef } from 'react'
import { NativeChatLinkClickContext } from '../links/actions/native-chat-link-click-context'
import { nativeChatOpenFileLinkClick } from '../links/actions/native-chat-open-file-link-click'
import { NativeChatSurface } from '../NativeChatSurface'
import { useNativeChatSurface } from '../use-native-chat-surface'
import { NativeChatComposer } from '../composer/NativeChatComposer'
import type { NativeChatComposerHandle } from '../composer/native-chat-composer-types'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import { useNativeChatRevealLatest } from '../messages/actions/use-native-chat-reveal-latest'
import { NativeChatScriptedContext } from './native-chat-scripted-context'

const NO_OPTIONS: NativeChatStructuredComposerTransport['optionsSurface'] = {
  getSnapshot: () => [],
  subscribe: () => () => {},
  setOption: async () => ({ snapshot: [] }),
  invokeAction: async () => ({ snapshot: [] })
}

type MessageListRef = ReturnType<typeof useNativeChatRevealLatest>['messageListRef']

/**
 * A conversation with no agent session behind it (a scripted agent, a sample chat) on the chat's own surface
 * and composer, so it looks and behaves as every other chat page. The caller draws the transcript and takes
 * what is sent.
 */
export function NativeChatScriptedSurface({
  id,
  working = false,
  canSend = true,
  conversationShown,
  isVisible = true,
  isFocusedGroup = true,
  placeholder,
  onSend,
  header,
  onOpenFile,
  children,
  ...dataAttributes
}: {
  /** Names the conversation: its draft and its find state are kept under it. */
  id: string
  working?: boolean
  canSend?: boolean
  conversationShown: boolean
  /** For a conversation in a workspace tab: whether its tab is shown, and in the focused group. */
  isVisible?: boolean
  isFocusedGroup?: boolean
  /** What the empty box says: these conversations take words only, no file references or commands. */
  placeholder: string
  onSend: (text: string) => void
  /** The pane's title actions, over the transcript as on every chat tab. */
  header?: React.ReactNode
  /** Opens a file the scripted agent names as a link; without it a file link does nothing. */
  onOpenFile?: (filePath: string) => void
  children: (messageListRef: MessageListRef) => React.ReactNode
} & Record<`data-${string}`, string | undefined>): React.JSX.Element {
  const composerRef = useRef<NativeChatComposerHandle>(null)
  const { messageListRef, revealLatest } = useNativeChatRevealLatest()
  const surface = useNativeChatSurface({
    tabId: id,
    sessionId: id,
    isVisible,
    isFocusedGroup,
    composerRef,
    transcriptRef: messageListRef,
    fileLinkContext: null,
    composerReady: true,
    conversationShown,
    menu: { showTerminalPaneActions: false },
    sessionHistory: 'workspace'
  })
  const transport: NativeChatStructuredComposerTransport = {
    runtime: 'local',
    sessionId: id,
    runtimeEnvironmentId: null,
    capturePresentation: () => () => true,
    acceptsImages: false,
    optionsSurface: NO_OPTIONS,
    optionSnapshot: [],
    send: (text) => {
      onSend(text)
      revealLatest()
      return true
    },
    dispatchCommand: async () => ({ handled: false, accepted: false, error: null }),
    onError: () => {}
  }
  const openFileLink = useMemo(
    () => (onOpenFile ? nativeChatOpenFileLinkClick(onOpenFile) : undefined),
    [onOpenFile]
  )
  const transcript = (
    <NativeChatScriptedContext.Provider value={true}>
      {children(messageListRef)}
    </NativeChatScriptedContext.Provider>
  )
  return (
    <NativeChatSurface
      surface={surface}
      working={working}
      // The header's actions float over the pane: the transcript scrolls below them, never under them.
      className={header ? 'relative pt-(--orca-pane-title-height)' : 'relative'}
      {...dataAttributes}
    >
      {header}
      {openFileLink ? (
        <NativeChatLinkClickContext value={openFileLink}>{transcript}</NativeChatLinkClickContext>
      ) : (
        transcript
      )}
      <NativeChatComposer
        ref={composerRef}
        terminalTabId={id}
        paneKey={id}
        draftScopeKey={id}
        targetPtyId={null}
        agent="claude"
        structuredTransport={transport}
        isWorking={working}
        canSend={canSend}
        plainPlaceholder={placeholder}
        onStop={() => {}}
        notices={[]}
      />
    </NativeChatSurface>
  )
}
