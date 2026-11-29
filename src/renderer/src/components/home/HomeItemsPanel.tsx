import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { useNow } from '@/lib/window-activity/use-now'
import { cn } from '@/lib/class-names'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { BotItemsSection } from '@/components/bots/items/BotItemsSection'
import { BotItemPane } from '@/components/bots/items/BotItemPane'
import { BotItemView } from '@/components/bots/items/BotItemView'
import { useBotItems } from '@/components/bots/items/use-bot-items'
import { useBotItemsSeenAtOpen } from '@/components/bots/items/use-bot-items-seen-mark'
import { useBotItemsShownList } from '@/components/bots/items/use-bot-items-shown-list'
import { useBotItemWalk } from '@/components/bots/items/use-bot-item-walk'
import { useBotItemBackFocus } from '@/components/bots/items/use-bot-item-back-focus'
import type { BotNeedsYouAsks } from '@/components/bots/BotNeedsYouSection'
import {
  BOT_ITEM_NO_FILTER,
  botItemGroupsInOrder,
  type BotItemFilter
} from '../../../../shared/bots/bot-item-groups'
import { botItemWalkReturnRow } from '../../../../shared/bots/bot-item-walk'
import {
  homeItemIsOpen,
  homeTasksBot,
  homeDayEndPassUids,
  useHomeItemsPanel
} from './home-task-items-host'
import { homeRecordsItemUid, peerTaskItemUid, taskItemUid } from './home-task-item-model'
import { useSidePanelInset } from './use-side-panel-inset'
import { HOME_DAY_END_PASS_ID } from './home-board-asks'
import { HomeDayEndPassSteps } from './HomeDayEndPassSteps'

const NO_ASKS: BotNeedsYouAsks = {
  needs: [],
  stoppedForSignIn: [],
  itemOf: () => null
}

/** 오늘 업무 정리's row: opening it starts the pass. */
export const HOME_DAY_END_PASS_UID = (): string => taskItemUid(HOME_DAY_END_PASS_ID)

const NO_GROUPS = {
  needs_you: [],
  working: [],
  waiting: [],
  planned: [],
  snoozed: [],
  stale: [],
  closed: []
}

/**
 * Home's right panel: my 업무 as Orca's item panel lists a bot's items, in its groups, and one 업무 opened in
 * the list's place with its timeline, its ask and the 1 / N stepper. The same components as a bot's Home tab.
 */
export function HomeItemsPanel({ className }: { className?: string }): React.JSX.Element {
  const t = useTranslate()
  useSidePanelInset('380px')
  const bot = useMemo(() => homeTasksBot(t('taskLoop.agent.name', 'Task agent')), [t])
  const items = useBotItems(bot)
  const read = items.read
  const seenAtOpen = useBotItemsSeenAtOpen(bot, read, items.landed)
  const [filter, setFilter] = useState<BotItemFilter>(BOT_ITEM_NO_FILTER)
  const [returnTo, setReturnTo] = useState<string | null>(null)
  const clock = useNow(60_000)
  const list = useBotItemsShownList(bot, read, filter, clock, seenAtOpen ?? '')
  const walk = useBotItemWalk(list, botRefKey(bot))
  const scroll = useRef<HTMLDivElement | null>(null)
  useBotItemBackFocus(walk.uid !== null, scroll)
  // 오늘 업무 정리 opens inside itself: the day's records first (not a 업무, so not counted), then each 업무 it
  // holds, 1 / N over those alone. `pass` is the 업무 it held as it opened.
  const [pass, setPass] = useState<string[] | null>(null)
  const passList = useMemo(() => {
    const uids = new Set(read ? homeDayEndPassUids() : [])
    return {
      groups: { ...NO_GROUPS, needs_you: (read?.items ?? []).filter((item) => uids.has(item.uid)) },
      closedTotal: 0,
      loadMoreClosed: null,
      closedEnded: true
    }
  }, [read])
  const passWalk = useBotItemWalk(passList, `${botRefKey(bot)}\u0000pass`)
  const startPass = useLatestHandler((): void => {
    const uids = passList.groups.needs_you.map((item) => item.uid)
    const records = homeRecordsItemUid()
    const first = homeItemIsOpen(records) ? records : uids[0]
    setReturnTo(null)
    walk.close()
    if (!first) {
      setPass(null)
      return
    }
    setPass(uids)
    passWalk.open(first)
  })
  const endPass = (): void => {
    setPass(null)
    passWalk.close()
    setReturnTo(null)
  }
  // A row or 업무 정리 elsewhere on Home opens its item here, once the list has it.
  const request = useHomeItemsPanel((state) => state.request)
  useEffect(() => {
    if (!request || !read || !read.items.some((item) => item.uid === request.uid)) {
      return
    }
    useHomeItemsPanel.setState({ request: null })
    if (request.uid === HOME_DAY_END_PASS_UID()) {
      startPass()
      return
    }
    setPass(null)
    passWalk.close()
    setReturnTo(null)
    walk.open(request.uid)
  }, [request, read, walk, passWalk, startPass])
  // In the pass, an answer goes on to the next 업무 by itself; after the last, back to the list.
  const answered = useHomeItemsPanel((state) => state.answered)
  const walkNow = useRef({ passWalk, passList })
  useEffect(() => {
    walkNow.current = { passWalk, passList }
  })
  useEffect(() => {
    if (!pass || !answered || answered.uid !== walkNow.current.passWalk.uid) {
      return
    }
    // Long enough to see the answer land.
    const timer = setTimeout(() => {
      useHomeItemsPanel.setState({ answered: null })
      const { passWalk: current, passList: live } = walkNow.current
      const first = live.groups.needs_you[0]?.uid
      if (answered.uid === homeRecordsItemUid() && first) {
        current.open(first)
      } else if (answered.uid !== homeRecordsItemUid() && current.canStep(1)) {
        current.step(1)
      } else {
        setPass(null)
        current.close()
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [answered, pass])
  const back = (): void => {
    if (pass) {
      endPass()
      setReturnTo(HOME_DAY_END_PASS_UID())
      return
    }
    const left = walk.close()
    const listed = botItemGroupsInOrder(list.groups).flatMap((rows) => rows.map((item) => item.uid))
    setReturnTo(left ? botItemWalkReturnRow(left.walk, left.uid, listed) : null)
  }
  return (
    <aside
      aria-label={t('home.tasks.title', 'My work')}
      data-home-items-panel=""
      className={cn(
        '@container/item-pane flex w-[380px] shrink-0 flex-col border-l border-border bg-sidebar',
        className
      )}
    >
      {pass && passWalk.uid ? (
        <BotItemPane
          bot={bot}
          uid={passWalk.uid}
          listed={read?.items.find((item) => item.uid === passWalk.uid)}
          walk={passWalk}
          offline={false}
          onBack={back}
          above={
            <HomeDayEndPassSteps
              uids={pass}
              items={read?.items ?? []}
              current={passWalk.uid}
              open={new Set(passList.groups.needs_you.map((item) => item.uid))}
            />
          }
        />
      ) : walk.uid ? (
        <BotItemPane
          bot={bot}
          uid={walk.uid}
          listed={read?.items.find((item) => item.uid === walk.uid)}
          walk={walk}
          offline={false}
          onBack={back}
        />
      ) : (
        <div
          ref={scroll}
          data-bot-items-scroller=""
          tabIndex={-1}
          className="@container scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto py-3 pr-2 pl-3.5 outline-none"
        >
          <BotItemsSection
            bot={bot}
            list={list}
            seenEventId={seenAtOpen}
            filter={filter}
            onFilter={setFilter}
            now={clock}
            focusUid={returnTo}
            onOpen={(item) => {
              if (item.uid === HOME_DAY_END_PASS_UID()) {
                startPass()
                return
              }
              setReturnTo(null)
              walk.open(item.uid)
            }}
            botRead={items}
            asks={NO_ASKS}
            offline={false}
            focusFallback={scroll}
            scroller={scroll}
          />
        </div>
      )}
    </aside>
  )
}

/** One 업무 as its item, alone: beside the Work board and in a task workspace's sidebar. */
export function HomeTaskItem({
  taskId,
  readOnly = false,
  writeElsewhere,
  className
}: {
  taskId: string
  /** A colleague's view of 마코's task: its history and progress notes, nothing to answer. */
  readOnly?: boolean
  /** Beside the task's own chat, whose input is the one place to write. */
  writeElsewhere?: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const bot = useMemo(() => homeTasksBot(t('taskLoop.agent.name', 'Task agent')), [t])
  return (
    <aside
      aria-label={t('home.tasks.title', 'My work')}
      data-work-task-panel={taskId}
      className={cn(
        '@container/item-pane flex w-[380px] shrink-0 flex-col border-l border-border bg-sidebar pt-2',
        className
      )}
    >
      <BotItemView
        key={taskId}
        bot={bot}
        uid={readOnly ? peerTaskItemUid(taskId) : taskItemUid(taskId)}
        readOnly={readOnly}
        writeElsewhere={writeElsewhere}
      />
    </aside>
  )
}
