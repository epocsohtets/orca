import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useShowsDeveloperPrompts } from '@/lib/inax/developer-prompts'
import { useInaxStore } from '@/lib/inax/inax-store'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { isRepoHidden } from '../../../../../shared/project/catalog/hidden-projects'

const DONE_KEY = 'orca.poc.home-project-hidden'

/**
 * Every new profile starts with the home folder as a project, 「~」 (initial-home-workspace.ts): a developer's
 * terminal. Without Code or signed in to inAX it is hidden once, as a hide by hand, so Settings shows it again.
 * Returns whether developer prompts show.
 */
export function useHideHomeProject(): boolean {
  const developerPrompts = useShowsDeveloperPrompts()
  const inaxKnown = useInaxStore((state) => state.connection !== 'unknown')
  const home = useAppStore((state) =>
    state.repos.find(
      (repo) => repo.kind === 'folder' && repo.displayName === '~' && !isRepoHidden(repo)
    )
  )
  useEffect(() => {
    if (developerPrompts || !inaxKnown || !home) {
      return
    }
    try {
      if (localStorage.getItem(DONE_KEY)) {
        return
      }
      localStorage.setItem(DONE_KEY, '1')
    } catch {
      return
    }
    void useAppStore
      .getState()
      .updateRepo(home.id, { hiddenAt: Date.now() }, { hostId: getRepoExecutionHostId(home) })
  }, [developerPrompts, inaxKnown, home])
  return developerPrompts
}
