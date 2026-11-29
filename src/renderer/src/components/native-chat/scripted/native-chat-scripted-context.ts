import { createContext } from 'react'

/** Inside a conversation with no agent session behind it: its turn times are made up, so none is shown. */
export const NativeChatScriptedContext = createContext(false)
