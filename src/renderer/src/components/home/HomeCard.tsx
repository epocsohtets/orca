import React, { useId, useState } from 'react'
import {
  Bot,
  Circle,
  CircleAlert,
  CircleCheckBig,
  Clock,
  FileText,
  MoreHorizontal
} from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { BOT_MASCOT_URLS } from '@/components/bots/bot-mascots'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { nameTintStyle } from '@/lib/name-tint'
import { cn } from '@/lib/class-names'
import type { HomeAgentState, HomeTaskWho } from './home-board'
import type { HomeProject } from './home-board-mock'

export const HOME_META_CLASS = 'text-xs leading-4 text-muted-foreground'
// The rail buttons' ring: muted-foreground holds 3:1 on both themes, where `ring` does not in light.
export const HOME_FOCUS_RING_CLASS =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-muted-foreground'
/** A row that opens or jumps. Rows bleed to the card's edges so the hover wash and the ring reach them. */
export const HOME_ROW_BUTTON_CLASS = `${HOME_FOCUS_RING_CLASS} w-full min-w-0 px-4 py-2 text-left transition-colors motion-reduce:transition-none hover:bg-accent`
/** What a row shows when it is open. */
export const HOME_ROW_DETAIL_CLASS = 'flex flex-col gap-2 bg-accent/50 px-4 py-3'
/** A group's name above its rows: 28px. */
export const HOME_GROUP_CLASS = `flex h-7 items-center gap-1.5 px-4 ${HOME_META_CLASS}`
/** The same name with a rule above it, on the rows' own left edge. */
export const HOME_GROUP_RULED_CLASS = `mx-4 flex h-7 items-center gap-1.5 border-t border-border ${HOME_META_CLASS}`
/** The board pages' own button rules: two weights only, no shadow on an outline button, 28px page buttons. */
export const HOME_BOARD_SCOPE_CLASS =
  '[&_button]:font-normal [&_[data-slot=badge]]:font-normal [&_button[data-variant=outline]]:shadow-none [&_button[data-size=sm]]:h-7 [&_button[data-size=sm]]:px-2.5 [&_button[data-size=sm]]:text-[13px] [&_button[data-size=sm]]:leading-5'
/** The board pages' width and the gap between their cards. */
export const HOME_BOARD_PAGE_CLASS = `@container/board-page rail-page-row-gutter mx-auto flex max-w-[calc(1200px+2*var(--rail-page-gutter))] flex-col gap-4 pt-6 pb-24 ${HOME_BOARD_SCOPE_CLASS}`
/**
 * Main and side columns, 2 to 1, by the page's own width (a side panel beside it takes its share): one column
 * below 72rem, where the side column would cut its rows' text.
 */
export const HOME_BOARD_COLUMNS_CLASS =
  'grid items-start gap-4 @min-[72rem]/board-page:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'

export type HomeCardTabs = {
  label: string
  value: string
  onValueChange: (value: string) => void
  items: readonly {
    value: string
    label: string
    count?: number
    data?: Record<`data-${string}`, string>
  }[]
}

/** A titled card: a 44px header (title, a line beside it, tabs and a link at the right), then the body. */
export function HomeCard({
  title,
  titleTip,
  aside,
  tabs,
  action,
  children,
  ...props
}: {
  title: string
  /** What the title's tooltip says; the aside then leaves a narrow header to it. */
  titleTip?: string
  aside?: React.ReactNode
  tabs?: HomeCardTabs
  action?: React.ReactNode
  children?: React.ReactNode
} & Record<`data-${string}`, string>): React.JSX.Element {
  const headingId = useId()
  const section = (
    <section aria-labelledby={headingId} className="@container/home-card flex min-w-0 flex-col">
      {/* Why wrap: a narrow card puts its tabs on a line under the title rather than squeezing them over it. */}
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5">
        <h2
          id={headingId}
          title={titleTip}
          className="shrink-0 text-sm leading-5 font-semibold text-foreground"
        >
          {title}
        </h2>
        <div
          className={`min-w-0 flex-1 truncate ${HOME_META_CLASS} ${titleTip ? '@max-[30rem]/home-card:hidden' : ''}`}
        >
          {aside}
        </div>
        {/* Why a group pushed right: a narrow header drops the aside, and the tabs keep their place. */}
        <div className="ml-auto flex min-w-0 items-center gap-3">
          {tabs ? (
            // A very narrow card wraps its tabs to a second line rather than cutting their names.
            <TabsList
              size="sm"
              aria-label={tabs.label}
              className="min-w-0 shrink @max-[20rem]/home-card:h-auto! @max-[20rem]/home-card:flex-wrap @max-[20rem]/home-card:justify-start"
            >
              {tabs.items.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="min-w-0 flex-[0_1_auto] @max-[20rem]/home-card:h-6 @max-[20rem]/home-card:flex-none"
                  {...item.data}
                >
                  {/* A narrow header cuts a long tab name before it pushes the link out of the card. */}
                  <span className="min-w-[2em] truncate">{item.label}</span>
                  {item.count === undefined ? null : (
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {item.count}
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          ) : null}
          {action}
        </div>
      </div>
      <div className="pb-4 empty:hidden">{children}</div>
    </section>
  )
  return (
    <Card size="board" {...props}>
      {tabs ? (
        <Tabs value={tabs.value} onValueChange={tabs.onValueChange}>
          {section}
        </Tabs>
      ) : (
        section
      )}
    </Card>
  )
}

export function HomeProjectDot({ project }: { project: HomeProject }): React.JSX.Element {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${HOME_META_CLASS}`}>
      {/* Why inline: project colours are data, as on the sidebar's project headers. */}
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: project.color }}
      />
      <span className="truncate">{project.name}</span>
    </span>
  )
}

/** A person or an agent: the first character of the name, on a tint that is fixed per name. */
/** The task agent's picture, as its chat and the item panel draw it (homeTasksBot); other names keep a letter. */
export function homeAgentPicture(t: Translate, name: string): string | undefined {
  return name === t('taskLoop.agent.name', 'Task agent') ? BOT_MASCOT_URLS.B1 : undefined
}

export function HomeAvatar({
  name,
  src,
  className
}: {
  name: string
  /** A picture in place of the letter: one agent has one mark everywhere. */
  src?: string
  /** Its size where it stands larger or smaller than a row's. */
  className?: string
}): React.JSX.Element {
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={cn(
        'flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs leading-4',
        className
      )}
      // Why inline: the tint is data, as a project's colour is.
      style={src ? undefined : nameTintStyle(name)}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : Array.from(name)[0]}
    </span>
  )
}

/** Up to three people, overlapping; past three a count. Names are in each avatar's tooltip. */
export function HomeAvatarStack({ names }: { names: readonly string[] }): React.JSX.Element {
  return (
    <span className="flex shrink-0 items-center">
      {names.slice(0, 3).map((name) => (
        <span key={name} className="-ml-1 rounded-full ring-1 ring-card first:ml-0">
          <HomeAvatar name={name} />
        </span>
      ))}
      {names.length > 3 ? (
        <span className={`ml-1 tabular-nums ${HOME_META_CLASS}`}>+{names.length - 3}</span>
      ) : null}
    </span>
  )
}

export type HomeRowState = NonNullable<HomeTaskWho> | 'done' | null

const STATE_ICON = {
  waiting: CircleAlert,
  blocked: Clock,
  // The agent, not a dashed ring: the panel draws 할 일 as a dashed ring.
  agentWorking: Bot,
  // A sheet, not a check: a check read as done.
  draft: FileText,
  done: CircleCheckBig
} as const

/** Where a row stands, as the icon in its first slot. Only "waits on me" has a colour. */
export function HomeStateIcon({ state }: { state: HomeRowState }): React.JSX.Element {
  const Icon = state ? STATE_ICON[state] : Circle
  return <Icon aria-hidden className={state === 'waiting' ? 'text-status-warning' : undefined} />
}

/** The one word for where a task stands, as its row's chip says it on Home and its card says it on Work. */
export function useHomeChipWords(): Record<NonNullable<HomeTaskWho>, string> {
  const t = useTranslate()
  return {
    waiting: t('home.chip.waiting', 'Needs me'),
    blocked: t('home.chip.blocked', 'Awaiting reply'),
    agentWorking: t('home.chip.working', 'Working'),
    draft: t('home.chip.draft', 'Draft ready')
  }
}

/** A row's one state word, after its title. */
export function HomeChip({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={cn(
        `inline-flex h-5 shrink-0 items-center rounded-full border border-border bg-muted/50 px-1.5 whitespace-nowrap ${HOME_META_CLASS}`,
        className
      )}
    >
      {children}
    </span>
  )
}

/**
 * One line of a list, 36px unless its title wraps: state icon, title, state chip, then the fixed columns
 * (project, people, date) and a 48px slot for the one button or the menu. The title is never cut.
 */
export function HomeRow({
  icon,
  title,
  tip,
  chip,
  project,
  context,
  people,
  date,
  dateAlert,
  action,
  onClick,
  expanded,
  button,
  onHover,
  ...props
}: {
  icon?: React.ReactNode
  title: string
  /** The whole sentence the row stands for. */
  tip?: string
  chip?: string
  project?: HomeProject
  /** What the row belongs to with no project colour (an inAX 조직과제), in the project's column. */
  context?: string
  people?: React.ReactNode
  date?: string
  dateAlert?: boolean
  /** Undefined: the list has no slot. Null: this row's slot is empty. */
  action?: React.ReactNode
  /** Absent: the row leads nowhere, and does not look as if it did. */
  onClick?: () => void
  expanded?: boolean
  button?: Record<`data-${string}`, string>
  /** The pointer is on the row: something tied to it elsewhere lights up. */
  onHover?: () => void
} & Record<`data-${string}`, string>): React.JSX.Element {
  const Main = onClick ? 'button' : 'div'
  const main = (
    <Main
      type={onClick ? 'button' : undefined}
      aria-expanded={expanded}
      className={`${HOME_FOCUS_RING_CLASS} flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left text-[13px] leading-5`}
      onClick={onClick}
      {...button}
    >
      {icon === undefined ? null : (
        <span className="flex shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
      )}
      {/* The whole title, wrapped: the project goes first, then (a very narrow card) the chip and date. */}
      <span className="min-w-0 break-keep wrap-break-word text-foreground">{title}</span>
      {chip ? (
        <span className="contents @max-[20rem]/home-card:hidden">
          <HomeChip>{chip}</HomeChip>
        </span>
      ) : null}
      <span className="min-w-0 flex-1" />
      <span className="flex shrink-0 items-center gap-6">
        {project ? (
          // A narrow card leaves the project to the item's own page: a dot alone says nothing.
          // Why two spans: `flex` on the same span would win over the container rule that hides it.
          <span className="@max-[40rem]/home-card:hidden">
            <span className="flex w-[140px] items-center gap-1.5">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              <span className={`truncate ${HOME_META_CLASS}`}>{project.name}</span>
            </span>
          </span>
        ) : context ? (
          <span className="@max-[40rem]/home-card:hidden">
            <span className={`block w-[140px] break-keep wrap-break-word ${HOME_META_CLASS}`}>
              {context}
            </span>
          </span>
        ) : null}
        {people}
        {date === undefined ? null : (
          <span
            className={`w-[72px] text-right @max-[20rem]/home-card:hidden text-xs leading-4 whitespace-nowrap tabular-nums ${dateAlert ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {date}
          </span>
        )}
      </span>
    </Main>
  )
  return (
    <li
      className={`group/home-row relative -mx-2 flex min-h-9 items-center rounded-md px-2 py-2 transition-colors before:absolute before:inset-x-2 before:top-0 before:border-t before:border-border motion-reduce:transition-none data-[highlighted=true]:bg-accent ${onClick ? 'hover:bg-accent' : ''}`}
      onMouseEnter={onHover}
      {...props}
    >
      {tip ? (
        <Tooltip>
          <TooltipTrigger asChild>{main}</TooltipTrigger>
          <TooltipContent side="top" sideOffset={4} className="max-w-sm">
            {tip}
          </TooltipContent>
        </Tooltip>
      ) : (
        main
      )}
      {action === undefined ? null : (
        <span className="ml-6 flex min-w-12 shrink-0 justify-end @max-[20rem]/home-card:ml-2 @max-[20rem]/home-card:min-w-0">
          {action}
        </span>
      )}
    </li>
  )
}

/** A row's other actions, in Orca's row menu: it shows on hover and on keyboard focus. */
export function HomeRowMenu({
  label,
  children,
  ...props
}: {
  label: string
  children: React.ReactNode
} & Record<`data-${string}`, string>): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      {/* Why the span: the button owns its own effects; the row shows and hides it from outside. */}
      <span
        className={
          open
            ? undefined
            : 'opacity-0 group-focus-within/home-row:opacity-100 group-hover/home-row:opacity-100 pointer-coarse:opacity-100'
        }
      >
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-toolbar"
            aria-label={label}
            {...props}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
      </span>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

const WHO_STATE = {
  agentWorking: 'working',
  waiting: 'waiting',
  blocked: 'idle',
  draft: 'done',
  working: 'working',
  idle: 'idle'
} as const

/** Who has it right now: the agent state glyph every agent surface uses, plus words. */
export function HomeWhoMarker({
  who,
  label
}: {
  who: NonNullable<HomeTaskWho> | HomeAgentState
  label: string
}): React.JSX.Element {
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 text-xs leading-4 ${
        // Red is for what is late; waiting on someone else's reply is grey (R6).
        who === 'waiting' ? 'text-foreground' : 'text-muted-foreground'
      }`}
    >
      <AgentStateDot state={WHO_STATE[who]} title={null} />
      <span className="truncate">{label}</span>
    </span>
  )
}
