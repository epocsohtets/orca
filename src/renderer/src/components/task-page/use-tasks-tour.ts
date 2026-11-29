import { useContextualTour } from '@/components/contextual-tours/use-contextual-tour'
import { useInaxStore } from '@/lib/inax/inax-store'

/** The Tasks tour, before the first inAX sign-in only: signed in, its bubble would sit over my inAX list. */
export function useTasksTour(enabled: boolean): void {
  const signedOut = useInaxStore((state) => state.connection === 'signedOut')
  useContextualTour('tasks', enabled && signedOut, 'tasks_open')
}
