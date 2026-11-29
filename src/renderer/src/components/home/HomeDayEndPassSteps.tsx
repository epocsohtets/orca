import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { localBotItemGlyph, localBotItemStatus } from '@/lib/local-bot-items'
import { BotItemStatusIcon } from '@/components/bots/items/BotItemStatusIcon'
import type { BotItem } from '../../../../shared/bots/bot-items'

/** 오늘 업무 정리 over the 업무 it opened: its name, then the 업무 it holds, one a line, the one open now marked and
 *  the ones answered dimmed. The lines only show; the stepper and the answers move through them. */
export function HomeDayEndPassSteps({
  uids,
  items,
  current,
  open
}: {
  uids: readonly string[]
  items: readonly BotItem[]
  current: string
  /** Still waiting on my answer. */
  open: ReadonlySet<string>
}): React.JSX.Element {
  const t = useTranslate()
  const rows = uids.flatMap((uid) => items.find((item) => item.uid === uid) ?? [])
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border/60 px-3.5 pt-1 pb-2">
      <h2 className="text-[15px] font-semibold leading-[21px] text-foreground">
        {t('home.wrapUp.today', 'Today’s wrap-up')}
      </h2>
      <ol className="-mx-2 flex flex-col">
        {rows.map((item) => {
          const status = localBotItemStatus(item)?.status ?? item.status
          const now = item.uid === current
          return (
            <li
              key={item.uid}
              aria-current={now ? 'step' : undefined}
              className={cn(
                'flex min-w-0 items-start gap-2 rounded-sm px-2 py-1 text-[13px] leading-5',
                now ? 'bg-accent font-medium text-foreground' : 'text-foreground',
                !now && !open.has(item.uid) && 'text-muted-foreground'
              )}
            >
              <span className="flex h-5 w-4 shrink-0 items-center justify-center">
                <BotItemStatusIcon
                  status={status}
                  glyph={status === 'planned' ? localBotItemGlyph(item) : undefined}
                />
              </span>
              <span className="min-w-0 flex-1 break-keep wrap-break-word">{item.title}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
