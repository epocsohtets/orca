import React from 'react'
import { CalendarPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openScheduleForm } from './meeting-navigation'

/** "Create meeting" in a chat's pane actions: the chat becomes the meeting's origin, not its owner. */
export function ScheduleMeetingFromChatButton({
  conversationId,
  title
}: {
  conversationId: string | null
  /** The task whose chat this is: the meeting starts with its title. */
  title?: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      data-meeting-schedule-from-chat=""
      onClick={() => openScheduleForm(conversationId, title ? { title } : {})}
    >
      <CalendarPlus aria-hidden />
      {t('meetings.schedule', 'Create meeting')}
    </Button>
  )
}
