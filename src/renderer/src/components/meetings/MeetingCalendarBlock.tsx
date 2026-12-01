import React from 'react'
import { FileText, Mic } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { HOME_FOCUS_RING_CLASS } from '@/components/home/HomeCard'
import type { CalendarEntry } from './meeting-calendar-layout'

/**
 * A meeting on the calendar: a quiet fill, stronger and outlined when it is the one picked. The fill is opaque,
 * mixed from the card: the hour lines and the time-now line pass under a block, not through its words. Its border
 * is the day's own surface, so blocks side by side stay apart and nothing shows between them.
 */
export const BLOCK_CLASS = `${HOME_FOCUS_RING_CLASS} flex min-w-0 cursor-pointer flex-col items-start rounded-md border border-[var(--day-surface,transparent)] bg-(--block-fill) px-1 py-1 text-left text-xs leading-4 text-foreground transition-colors motion-reduce:transition-none [--block-fill:color-mix(in_srgb,var(--foreground)_10%,var(--card))] hover:[--block-fill:color-mix(in_srgb,var(--foreground)_15%,var(--card))] data-[current=true]:[--block-fill:color-mix(in_srgb,var(--foreground)_20%,var(--card))] data-[current=true]:ring-1 data-[current=true]:ring-foreground data-[current=true]:ring-inset dark:[--block-fill:color-mix(in_srgb,var(--foreground)_20%,var(--card))] dark:hover:[--block-fill:color-mix(in_srgb,var(--foreground)_25%,var(--card))] dark:data-[current=true]:[--block-fill:color-mix(in_srgb,var(--foreground)_30%,var(--card))]`

/** A meeting's state in the words and icons every list uses: recording now, or minutes ready. */
export function EntryMark({ entry }: { entry: CalendarEntry }): React.JSX.Element | null {
  const t = useTranslate()
  const recording = entry.meeting?.recordingStartedAt != null
  if (!recording && !entry.meeting?.minutes) {
    return null
  }
  const Icon = recording ? Mic : FileText
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-muted-foreground">
      <Icon aria-hidden className={recording ? 'size-3.5 text-destructive' : 'size-3.5'} />
      {recording
        ? t('meetings.chip.recording', 'Recording')
        : t('meetings.minutes.card', 'Minutes')}
    </span>
  )
}
