// What a Waiting item waits on, as one line at the top of its body: the Needs you card's calm sibling, on
// the comment card's surface with nothing to answer. Once the item moves on, the line goes and the move
// reads as a plain line in Activity again.
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { useNow } from '@/lib/window-activity/use-now'
import { localBotItemStatus } from '@/lib/local-bot-items'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import { Hourglass } from 'lucide-react'

/** What the item waits on; none when it only repeats the status the header names. */
export function botItemShownWait(item: BotItem): BotItem['wait'] | null {
  return item.status === 'waiting' &&
    item.wait &&
    item.wait.text !== localBotItemStatus(item)?.label
    ? item.wait
    : null
}

export function BotItemWaitCard({ item }: { item: BotItem }): React.JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const now = useNow(60_000)
  const wait = botItemShownWait(item)
  const title = t('bots.items.activity.waitingOn', 'Waiting on')
  return wait ? (
    // Bleeding past the column as comment cards do.
    <div
      role="note"
      aria-label={title}
      className="-mx-2 flex min-w-0 items-center gap-2 rounded-[10px] bg-foreground/[0.035] px-2 py-1.5 inset-ring inset-ring-border dark:bg-muted"
    >
      {/* Not the Waiting status glyph: beside the header's status, that read as a second status. */}
      <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
        <Hourglass aria-hidden className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px] leading-[19px] text-foreground">
        {wait.text}
      </span>
      {/* How long it has waited, as an agent's last activity reads elsewhere ("5시간 전"). */}
      <time
        dateTime={new Date(wait.at).toISOString()}
        className="shrink-0 text-2xs text-muted-foreground tabular-nums"
      >
        {formatUiRelativeTime(Math.min(-60_000, wait.at - now), intlLocale)}
      </time>
    </div>
  ) : null
}
