import { useEffect, useState } from 'react'
import { useInaxStore } from '@/lib/inax/inax-store'
import type { InaxCalendarEvent } from '../../../../shared/inax/inax-types'

/** My inAX calendar from `startMs` up to `endMs`, signed in; the last answer stays while the next is on its way. */
export function useInaxCalendarEvents(startMs: number, endMs: number): InaxCalendarEvent[] {
  const signedIn = useInaxStore((state) => state.connection === 'signedIn')
  const [events, setEvents] = useState<InaxCalendarEvent[]>([])
  useEffect(() => {
    if (!signedIn) {
      setEvents([])
      return
    }
    let stale = false
    void window.api.inax.calendar(startMs, endMs).then((result) => {
      if (!stale && result.ok) {
        setEvents(result.value)
      }
    })
    return () => {
      stale = true
    }
  }, [signedIn, startMs, endMs])
  return events
}
