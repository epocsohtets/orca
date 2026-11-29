import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { HomeAvatar } from '@/components/home/HomeCard'

/** The meeting agent's one mark everywhere: its tile in Home's agent table, sized for where it stands. */
export function MeetingAgentMark({ className }: { className?: string }): React.JSX.Element {
  const t = useTranslate()
  return <HomeAvatar name={t('meetings.bot.name', 'Meeting agent')} className={className} />
}
