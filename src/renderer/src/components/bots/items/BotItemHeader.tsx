// The open item's top: number and title, when and where it was made, its status (and snooze) and its links. It
// stays at the top of the item's scroll the whole time (CSS sticky, nothing read on scroll), so the
// links are in view while the owner reads the activity or answers a question below.
import { useEffect, useRef } from 'react'
import { AlarmClock, Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useNow } from '@/lib/window-activity/use-now'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import {
  botItemPickerStatuses,
  formatBotItemNumber,
  isBotItemLive,
  isBotItemSnoozed,
  isOpenBotItemStatus,
  type BotItem,
  type BotItemStatus
} from '../../../../../shared/bots/bot-items'
import { BotItemLinkChips } from './BotItemLinkChips'
import { BotItemStatusIcon } from './BotItemStatusIcon'
import { BotItemSnoozeMenuItems, type BotItemSnoozing } from './BotItemSnooze'
import { formatBotItemSnoozeTime } from './bot-item-snooze-time'
import { botItemPickName, botItemStatusName } from './bot-item-status-name'
import { botHostTakes } from '../bot-host-capability'
import { localBotItems, type LocalItemStatuses } from '@/lib/local-bot-items'
import { BOTS_ITEM_WAITING_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import { NativeChatMessageTimestamp } from '../../native-chat/messages/rows/NativeChatMessageTimestamp'

export function BotItemHeader({
  bot,
  item,
  chatTitle,
  deleted,
  onStatus,
  snoozing,
  scrollRef
}: {
  bot: Bot
  item: BotItem
  chatTitle: string
  /** Gone from the host: its status can no longer change. */
  deleted: boolean
  onStatus: (to: BotItemStatus) => void
  snoozing: BotItemSnoozing
  /** The item's scroller: a control Tab reaches is scrolled clear of this header, not under it. */
  scrollRef: React.RefObject<HTMLDivElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const header = useRef<HTMLDivElement | null>(null)
  useScrollPaddingBelow(scrollRef, header)
  const now = useNow(60_000)
  const snoozed = isBotItemSnoozed(item, now)
  return (
    <div
      ref={header}
      className="sticky top-0 z-10 flex shrink-0 flex-col gap-1.5 border-b border-border/60 bg-sidebar px-3.5 pt-1 pb-2"
    >
      <div>
        <h2
          title={item.title}
          className="line-clamp-2 break-words text-[15px] font-semibold leading-[21px] text-foreground [@media(max-height:620px)]:line-clamp-1"
        >
          <span className="font-normal tabular-nums text-muted-foreground">
            {formatBotItemNumber(item.number)}
          </span>{' '}
          {item.title}
        </h2>
        <div className="flex min-w-0 items-center gap-2">
          <StatusMenu
            item={item}
            waiting={botHostTakes(bot, BOTS_ITEM_WAITING_CAPABILITY)}
            disabled={deleted}
            onStatus={onStatus}
            snoozing={snoozing}
          />
          {/* The date stays whole; the chat title truncates, and a narrow pane drops it (the title's
              number and the Chat row already say both); so does Needs you beside the status. */}
          <p className="flex min-w-0 gap-1 text-xs text-muted-foreground">
            {item.due ? (
              <span
                className={
                  item.due.late
                    ? 'shrink-0 font-medium text-destructive'
                    : 'shrink-0 text-foreground'
                }
              >
                {item.due.label}
                <span className="font-normal text-muted-foreground"> ·</span>
              </span>
            ) : null}
            {/* The number is the title's already. */}
            <span className="min-w-0 truncate @max-[360px]:hidden [[data-needs-you]~p_&]:hidden">
              {chatTitle}
              {Number.isNaN(new Date(item.createdAt).getTime()) ? null : ' ·'}
            </span>
            <NativeChatMessageTimestamp
              timestamp={item.createdAt}
              className="shrink-0 text-muted-foreground"
            />
          </p>
        </div>
        {snoozed && item.snoozedUntil !== null ? (
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <AlarmClock className="size-3 shrink-0" />
            <span className="min-w-0 truncate">
              {t('bots.items.snooze.until', 'Snoozed until {{when}}', {
                when: formatBotItemSnoozeTime(item.snoozedUntil, now)
              })}
            </span>
            <Button
              variant="outline"
              size="xs"
              className="ml-auto h-[22px]"
              disabled={deleted}
              onClick={() => snoozing.snooze([item], null)}
            >
              {t('bots.items.snooze.unsnooze', 'Unsnooze')}
            </Button>
          </div>
        ) : null}
      </div>
      <BotItemLinkChips bot={bot} links={item.links} chat={chatTitle} />
    </div>
  )
}

/** Keyboard focus and scroll-into-view stop below the header rather than under it. Measured when the
 *  header changes size, never on scroll. */
function useScrollPaddingBelow(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  header: React.RefObject<HTMLDivElement | null>
): void {
  useEffect(() => {
    const root = scrollRef.current
    const node = header.current
    if (!root || !node || typeof ResizeObserver === 'undefined') {
      return
    }
    const previous = root.style.scrollPaddingTop
    const measure = (): void => {
      root.style.scrollPaddingTop = `${node.getBoundingClientRect().height}px`
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    measure()
    return () => {
      observer.disconnect()
      root.style.scrollPaddingTop = previous
    }
  }, [scrollRef, header])
}

function StatusMenu({
  item,
  waiting,
  disabled,
  onStatus,
  snoozing
}: {
  item: BotItem
  /** The item's host has Waiting. */
  waiting: boolean
  disabled: boolean
  onStatus: (to: BotItemStatus) => void
  snoozing: BotItemSnoozing
}): React.JSX.Element {
  const t = useTranslate()
  // A server with statuses of its own names them; Waiting then asks nothing.
  const local = localBotItems(item.owner.botId)
  const own = local?.statuses
  const name = (status: BotItemStatus): string =>
    own?.find((entry) => entry.status === status)?.label ?? botItemStatusName(status, t)
  // The chip shows which of the server's statuses the item is in; Needs you goes beside it.
  const shown = local?.statusOf?.(item) ?? item.status
  const per = local?.itemStatuses?.(item)
  if (per) {
    return <OwnStatusMenu item={item} statuses={per} disabled={disabled} snoozing={snoozing} />
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="xs" className="-ml-1.5 shrink-0" disabled={disabled}>
            <BotItemStatusIcon status={shown} live={shown === item.status && isBotItemLive(item)} />
            {/* Waiting on something else than the menu's Waiting reads as Orca's Waiting. */}
            {shown === item.status &&
            item.status === 'waiting' &&
            item.wait &&
            item.wait.text !== name('waiting')
              ? botItemStatusName('waiting', t)
              : name(shown)}
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {(own?.map((entry) => entry.status) ?? botItemPickerStatuses(waiting)).map((status) => (
            <DropdownMenuItem
              key={status}
              // Waiting again edits what it waits on.
              disabled={status === item.status && (status !== 'waiting' || own !== undefined)}
              onSelect={() => onStatus(status)}
            >
              <span className="flex w-4 justify-center">
                <BotItemStatusIcon status={status} />
              </span>
              <span className="flex-1">{own ? name(status) : botItemPickName(status, t)}</span>
              {status === shown ? <Check className="size-3" /> : null}
            </DropdownMenuItem>
          ))}
          {isOpenBotItemStatus(item.status) ? (
            <>
              <DropdownMenuSeparator />
              <BotItemSnoozeMenuItems items={[item]} snoozing={snoozing} />
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {shown !== item.status && item.status === 'needs_you' ? (
        <span
          data-needs-you=""
          className="flex shrink-0 items-center gap-1 text-xs text-foreground"
        >
          <BotItemStatusIcon status="needs_you" />
          {botItemStatusName('needs_you', t)}
          <span className="text-muted-foreground">·</span>
        </span>
      ) : null}
    </>
  )
}

/** An item from a tracker with statuses of its own (an inAX task): its chip and menu name those. */
function OwnStatusMenu({
  item,
  statuses,
  disabled,
  snoozing
}: {
  item: BotItem
  statuses: LocalItemStatuses
  disabled: boolean
  snoozing: BotItemSnoozing
}): React.JSX.Element {
  const t = useTranslate()
  const current = statuses.options.find((option) => option.key === statuses.current)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="xs"
            className="-ml-1.5 shrink-0"
            disabled={disabled}
            data-item-own-status={statuses.current}
          >
            <BotItemStatusIcon status={current?.icon ?? item.status} glyph={current?.glyph} />
            {current?.label ?? statuses.current}
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {statuses.options.map((option) => (
            <DropdownMenuItem
              key={option.key}
              disabled={option.key === statuses.current}
              onSelect={() => statuses.select(option.key)}
            >
              <span className="flex w-4 justify-center">
                <BotItemStatusIcon status={option.icon} glyph={option.glyph} />
              </span>
              <span className="flex-1">{option.label}</span>
              {option.key === statuses.current ? <Check className="size-3" /> : null}
            </DropdownMenuItem>
          ))}
          {isOpenBotItemStatus(item.status) ? (
            <>
              <DropdownMenuSeparator />
              <BotItemSnoozeMenuItems items={[item]} snoozing={snoozing} />
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {item.status === 'needs_you' ? (
        <span
          data-needs-you=""
          className="flex shrink-0 items-center gap-1 text-xs text-foreground"
        >
          <BotItemStatusIcon status="needs_you" />
          {botItemStatusName('needs_you', t)}
          <span className="text-muted-foreground">·</span>
        </span>
      ) : null}
    </>
  )
}
