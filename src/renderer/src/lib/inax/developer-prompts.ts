import { useAppStore } from '@/store'
import {
  normalizeWorkStyles,
  type WorkStyleSettings
} from '../../../../shared/settings/work-styles'
import { useInaxStore } from './inax-store'

/**
 * Tips, tours, the GitHub star request, the simulator hint and the sidebar's setup rows teach a developer's
 * tools: only for someone who chose Code and is not signed in to inAX.
 */
export function showsDeveloperPrompts(
  settings: WorkStyleSettings | null | undefined,
  inaxSignedIn: boolean
): boolean {
  return !inaxSignedIn && normalizeWorkStyles(settings?.workStyles).includes('code')
}

export function useShowsDeveloperPrompts(): boolean {
  const inaxSignedIn = useInaxStore((state) => state.connection === 'signedIn')
  return useAppStore((state) => showsDeveloperPrompts(state.settings, inaxSignedIn))
}

/** The same, read once outside React, for prompts that arrive as events. */
export function showsDeveloperPromptsNow(): boolean {
  return showsDeveloperPrompts(
    useAppStore.getState().settings,
    useInaxStore.getState().connection === 'signedIn'
  )
}
