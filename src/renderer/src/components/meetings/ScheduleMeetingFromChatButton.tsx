import React from 'react'
import { CalendarPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openScheduleForm } from './meeting-navigation'
import type { MeetingComposing } from './meetings-store'

/** "Create meeting" in a chat's pane actions: the chat becomes the meeting's origin, not its owner. */
export function ScheduleMeetingFromChatButton({
  conversationId,
  task
}: {
  conversationId: string | null
  /** The task whose chat this is: the meeting starts with its title and stays linked to it. */
  task?: MeetingComposing['task']
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      data-meeting-schedule-from-chat=""
      onClick={() => openScheduleForm(conversationId, { task })}
    >
      <CalendarPlus aria-hidden />
      {t('meetings.schedule', 'New meeting')}
    </Button>
  )
}
