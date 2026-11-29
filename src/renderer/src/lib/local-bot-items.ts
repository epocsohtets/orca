// A bot whose items this window serves itself instead of a bot host: the item panel's components read
// and write it through the usual bot calls, and its chat opens wherever the server says.
import type { BotItem, BotItemStatus } from '../../../shared/bots/bot-items'
import type { BotItemListGroup } from '../../../shared/bots/bot-item-groups'

export type LocalBotItems = {
  call: (method: string, params: unknown) => Promise<unknown>
  openChat: (chatId: string) => void
  /** Starts an agent on the item from its panel, when one can be started on it now. */
  start?: (item: BotItem) => (() => void) | undefined
  /** What the status menu offers, by its own names, when the server's statuses are not Orca's six. */
  statuses?: readonly { status: BotItemStatus; label: string }[]
  /** Which of `statuses` the item is in, when Orca's status (which groups it) says something else. */
  statusOf?: (item: BotItem) => BotItemStatus | undefined
  /** An agent of this window's own is working on the item now, with no worker link to say so. */
  live?: (item: BotItem) => boolean
  /** An item whose tracker has statuses of its own, other than `statuses`: its chip and menu use these. */
  itemStatuses?: (item: BotItem) => LocalItemStatuses | undefined
  /** The server's own groups after Needs you, in order, and which one an item is in (null: Orca's group). */
  groups?: () => {
    columns: readonly Omit<BotItemListGroup, 'items'>[]
    keyOf: (item: BotItem) => string | null
    rank?: (item: BotItem) => number
    pinned?: (item: BotItem) => boolean
  }
}

export type LocalItemStatuses = {
  current: string
  options: readonly { key: string; label: string; icon: BotItemStatus; glyph?: 'backlog' }[]
  select: (key: string) => void
}

const served = new Map<string, LocalBotItems>()

export function serveLocalBotItems(botId: string, items: LocalBotItems): () => void {
  served.set(botId, items)
  return () => {
    if (served.get(botId) === items) {
      served.delete(botId)
    }
  }
}

export function localBotItems(botId: unknown): LocalBotItems | undefined {
  return typeof botId === 'string' ? served.get(botId) : undefined
}

/** The glyph of the status the item is in, when its server draws that status apart (inAX's 백로그). */
export function localBotItemGlyph(item: BotItem): 'backlog' | undefined {
  const own = localBotItems(item.owner.botId)?.itemStatuses?.(item)
  return own?.options.find((option) => option.key === own.current)?.glyph
}

/** The item's status by its server's own name, when its server has statuses of its own. */
export function localBotItemStatus(
  item: BotItem
): { status: BotItemStatus; label: string } | undefined {
  const own = localBotItems(item.owner.botId)
  const status = own?.statusOf?.(item) ?? item.status
  return own?.statuses?.find((entry) => entry.status === status)
}

/** Whether this window's own agent is working on the item now. */
export function localBotItemLive(item: BotItem): boolean {
  return localBotItems(item.owner.botId)?.live?.(item) ?? false
}
