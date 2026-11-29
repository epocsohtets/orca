import { describe, expect, it } from 'vitest'
import { useInaxStore } from '@/lib/inax/inax-store'
import { chatConversation, sampleChats } from './chat-workspace'
import { SIDEBAR_CHAT_CONVERSATIONS } from './sidebar-chat-mock-data'

describe('sample chats while signed in to real inAX', () => {
  it('lists and opens none signed in, and the whole sample signed out', () => {
    const someChat = SIDEBAR_CHAT_CONVERSATIONS[0].id
    useInaxStore.setState({ connection: 'signedIn' })
    expect(sampleChats()).toEqual([])
    expect(chatConversation(someChat)).toBeUndefined()

    useInaxStore.setState({ connection: 'signedOut' })
    expect(sampleChats()).toHaveLength(SIDEBAR_CHAT_CONVERSATIONS.length)
    expect(chatConversation(someChat)?.id).toBe(someChat)
  })
})
