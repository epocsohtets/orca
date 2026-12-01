import React, { useState } from 'react'
import { FileText, Search } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { HOME_META_CLASS } from '@/components/home/HomeCard'
import { useMeetingText } from './MeetingParts'
import type { Meeting } from './meeting-types'

/** Finds a meeting by its title: the ones to come first, then the ones that left minutes. */
export function MeetingFinder({
  meetings,
  onPick
}: {
  meetings: readonly Meeting[]
  onPick: (meeting: Meeting) => void
}): React.JSX.Element {
  const t = useTranslate()
  const text = useMeetingText()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const label = t('meetings.finder.label', 'Search meetings')
  const groups = [
    {
      name: t('meetings.pane.upcoming', 'Coming up'),
      rows: meetings.filter((m) => !m.minutes).sort((a, b) => a.startsAt - b.startsAt)
    },
    {
      name: t('meetings.pane.past', 'Past'),
      rows: meetings.filter((m) => m.minutes).sort((a, b) => b.startsAt - a.startsAt)
    }
  ]
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" data-meeting-finder="">
          <Search aria-hidden />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <Command label={label}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('meetings.form.title', 'Title')}
          />
          <CommandList>
            {groups.map((group) =>
              group.rows.length === 0 ? null : (
                <CommandGroup key={group.name} heading={group.name}>
                  {group.rows.map((meeting) => (
                    <CommandItem
                      key={meeting.id}
                      value={`${meeting.title} ${meeting.id}`}
                      keywords={[meeting.title]}
                      data-meeting-found={meeting.id}
                      onSelect={() => {
                        setOpen(false)
                        setQuery('')
                        onPick(meeting)
                      }}
                    >
                      {meeting.minutes ? <FileText aria-hidden /> : null}
                      <span className="min-w-0 flex-1 break-keep wrap-anywhere">
                        {meeting.title}
                      </span>
                      <span className={`shrink-0 tabular-nums ${HOME_META_CLASS}`}>
                        {text.whenShort(meeting)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
