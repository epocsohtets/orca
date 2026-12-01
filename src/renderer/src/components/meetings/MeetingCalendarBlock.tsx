import React, { useLayoutEffect, useRef, useState } from 'react'
import { FileText, Mic } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { HOME_FOCUS_RING_CLASS } from '@/components/home/HomeCard'
import type { CalendarEntry } from './meeting-calendar-layout'
import { useMeetingText } from './MeetingParts'

/**
 * A meeting on the calendar. To come: a quiet fill. Over: the same shape, fill and title one step lighter. Picked:
 * an outline only. The fill is opaque, mixed from the card: the hour lines and the time-now line pass under a
 * block, not through its words. Its own border is the card's, so blocks side by side stay apart.
 */
export const BLOCK_CLASS = `${HOME_FOCUS_RING_CLASS} flex min-w-0 cursor-pointer flex-col items-start rounded-md border border-card bg-(--block-fill) px-1 text-left text-xs leading-4 text-foreground transition-colors motion-reduce:transition-none [--block-fill:color-mix(in_srgb,var(--foreground)_10%,var(--card))] hover:[--block-fill:color-mix(in_srgb,var(--foreground)_15%,var(--card))] data-[past=true]:text-muted-foreground data-[past=true]:[--block-fill:color-mix(in_srgb,var(--foreground)_5%,var(--card))] data-[past=true]:hover:[--block-fill:color-mix(in_srgb,var(--foreground)_10%,var(--card))] data-[current=true]:border-foreground dark:[--block-fill:color-mix(in_srgb,var(--foreground)_24%,var(--card))] dark:hover:[--block-fill:color-mix(in_srgb,var(--foreground)_29%,var(--card))] dark:data-[past=true]:[--block-fill:color-mix(in_srgb,var(--foreground)_8%,var(--card))] dark:data-[past=true]:hover:[--block-fill:color-mix(in_srgb,var(--foreground)_13%,var(--card))]`

/** A meeting's state in the words and icons every list uses: recording now, or minutes ready. */
export function EntryMark({
  entry,
  iconOnly = false
}: {
  entry: CalendarEntry
  /** Where there is no room for the word. */
  iconOnly?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const recording = entry.meeting?.recordingStartedAt != null
  if (!recording && !entry.meeting?.minutes) {
    return null
  }
  const Icon = recording ? Mic : FileText
  const word = recording
    ? t('meetings.chip.recording', 'Recording')
    : t('meetings.minutes.card', 'Minutes')
  return (
    <span className="inline-flex h-4 shrink-0 items-center gap-0.5 whitespace-nowrap text-muted-foreground">
      <Icon
        aria-hidden={!iconOnly}
        aria-label={iconOnly ? word : undefined}
        className={recording ? 'size-3.5 text-destructive' : 'size-3.5'}
      />
      {iconOnly ? null : word}
    </span>
  )
}

const LINE_PX = 16
const PAD_X_PX = 4
/** Narrower than four letters a line, a block carries no title: picking it shows the meeting beside the calendar. */
const MIN_TITLE_PX = 48
// shortcut: the widths of "00:00–00:00" (73.6px) and of an icon with its word (47.6px) at 12px, measured once in
// the app and rounded up; measure again if the type changes.
/** A stacked block narrower than this shows its title alone: the axis and the card beside say when. */
const STACK_TIME_MIN_PX = 220
const TIME_PX = 76
const MARK_PX = 50

/** The last whole line that fits fades out at its end: no cut letters, no ellipsis. */
const fadeLastLine = (lines: number): React.CSSProperties => {
  const image =
    lines > 1
      ? 'linear-gradient(#000, #000), linear-gradient(to right, #000 calc(100% - 2.5em), transparent)'
      : 'linear-gradient(to right, #000 calc(100% - 2.5em), transparent)'
  const size =
    lines > 1 ? `100% ${(lines - 1) * LINE_PX}px, 100% ${LINE_PX}px` : `100% ${LINE_PX}px`
  return {
    maskImage: image,
    maskSize: size,
    maskPosition: lines > 1 ? 'top, bottom' : 'top',
    maskRepeat: 'no-repeat'
  }
}

/**
 * A block on the hour axis, as tall as the meeting is long whatever its words: the title wraps over the lines the
 * block holds, the time gives way first (the axis says it), the state mark stays, and what is left of the title
 * fades at the end of the last line. The whole title is in the tooltip and beside the calendar.
 */
export function TimeBlock({
  entry,
  startShown = false,
  heightPx,
  past,
  picked,
  onPick,
  style
}: {
  entry: CalendarEntry
  /** The block is not at its own time on the axis, so its title line starts with that time. */
  startShown?: boolean
  heightPx: number
  past: boolean
  picked: boolean
  onPick: (id: string) => void
  style: React.CSSProperties
}): React.JSX.Element {
  const text = useMeetingText()
  const block = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLSpanElement>(null)
  // Wide and one line until measured, which is before the first paint.
  const [measured, setMeasured] = useState({ width: 999, titleLines: 1, cut: false })
  useLayoutEffect(() => {
    const [blockEl, titleEl] = [block.current, title.current]
    if (!blockEl || !titleEl) {
      return
    }
    const measure = (): void => {
      const next = {
        width: blockEl.clientWidth - 2 * PAD_X_PX,
        titleLines: Math.max(1, Math.round(titleEl.offsetHeight / LINE_PX)),
        // A one-line title runs past the block's edge instead of wrapping out of sight.
        cut: titleEl.scrollWidth > titleEl.clientWidth + 1
      }
      setMeasured((current) =>
        current.width === next.width &&
        current.titleLines === next.titleLines &&
        current.cut === next.cut
          ? current
          : next
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(blockEl)
    observer.observe(titleEl)
    return () => observer.disconnect()
  }, [])

  const hasMark = entry.meeting?.recordingStartedAt != null || Boolean(entry.meeting?.minutes)
  // Whole lines inside the usual 4px above and below; a block too short for that keeps one line with less.
  const lines = Math.max(Math.floor((heightPx - 10) / LINE_PX), heightPx >= LINE_PX + 4 ? 1 : 0)
  const padY = Math.min(4, Math.max(0, Math.floor((heightPx - 2 - lines * LINE_PX) / 2)))
  const titled = lines > 0 && measured.width >= MIN_TITLE_PX
  // One line holds the title and the mark's icon together; from two, the mark has the last line.
  const markLine = titled && hasMark && lines > 1
  const timeFits = measured.width >= (hasMark ? MARK_PX + 6 + TIME_PX : TIME_PX)
  const showTime = titled && timeFits && (markLine || measured.titleLines + 1 <= lines)
  const metaLine = markLine || showTime
  const titleLines = titled ? Math.min(measured.titleLines, lines - (metaLine ? 1 : 0)) : 0
  const range = `${text.time(entry.startsAt)}–${text.time(entry.endsAt)}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={block}
          type="button"
          className={`${BLOCK_CLASS} overflow-hidden`}
          style={{ ...style, paddingTop: padY, paddingBottom: padY }}
          data-meeting-calendar-entry={entry.id}
          data-current={picked}
          data-past={past}
          aria-pressed={picked}
          aria-label={`${entry.title} ${range}`}
          onClick={() => onPick(entry.id)}
        >
          <span
            className="flex w-full shrink-0 items-start gap-1 overflow-hidden font-medium"
            style={{
              height: (titled ? titleLines : lines > 0 && hasMark ? 1 : 0) * LINE_PX,
              ...((measured.titleLines > titleLines || measured.cut) && titleLines > 0
                ? fadeLastLine(titleLines)
                : null)
            }}
          >
            {lines > 0 && hasMark && !markLine ? <EntryMark entry={entry} iconOnly /> : null}
            <span
              ref={title}
              // One line holds as many letters as fit and fades at the edge: wrapped, the rest would be out of sight
              // and the line would end at a word with nothing to say more follows.
              className={`min-w-0 ${lines <= 1 ? 'flex-1 overflow-hidden whitespace-nowrap' : 'break-keep wrap-anywhere'} ${titled ? '' : 'invisible'}`}
            >
              {entry.title}
            </span>
            {/* The title comes first; the start time follows only where the block is wide enough for both. */}
            {titled && startShown && measured.width >= STACK_TIME_MIN_PX ? (
              <span className="shrink-0 font-normal text-muted-foreground tabular-nums">
                {text.time(entry.startsAt)}
              </span>
            ) : null}
          </span>
          {metaLine ? (
            <span className="flex h-4 w-full shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-muted-foreground tabular-nums">
              {showTime ? range : null}
              {markLine ? <EntryMark entry={entry} /> : null}
            </span>
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4} className="max-w-sm">
        {entry.title} · {range}
      </TooltipContent>
    </Tooltip>
  )
}
