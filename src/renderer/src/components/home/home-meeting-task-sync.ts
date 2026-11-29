import { setTaskStatus, useMeetings } from '@/components/meetings/meetings-store'
import { scopeMeetingsToInax } from '@/components/meetings/meetings-inax-scope'
import { useInaxStore } from '@/lib/inax/inax-store'
import { useHomeBoardStore } from './home-board-store'

// A follow-up task is one task: what I confirm onto inAX is the status its meeting's minutes show.
useHomeBoardStore.subscribe((state) => {
  for (const task of useMeetings.getState().tasks) {
    const status = state.inax[task.id]?.status
    // The minutes have three states; "in review" is still in progress there.
    const next = status === 'review' ? 'inProgress' : status
    if (next && next !== task.status) {
      setTaskStatus(task.id, next)
    }
  }
})

// Signed in to real inAX, no sample meeting anywhere; signed out, the sample again. 'unknown' waits for the answer.
const scope = (connection: string): void => {
  if (connection !== 'unknown') {
    scopeMeetingsToInax(connection === 'signedIn')
  }
}
scope(useInaxStore.getState().connection)
useInaxStore.subscribe((state, before) => {
  if (state.connection !== before.connection) {
    scope(state.connection)
  }
})
