import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { useProjectHostSetupProjection } from '@/store/projects/use-project-host-setup-projection'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  hidesDeveloperChrome,
  workspaceListForWorkStyles,
  type WorkStyleSettings
} from '../../../../../../shared/settings/work-styles'
import {
  indexSidebarFeed,
  type SidebarFeedIndex
} from '../../../../../../shared/sidebar-list/feed/sidebar-feed-index'
import { EMPTY_PROJECT_GROUPS } from '../viewport/viewport-props'

/** The store's repos, worktrees, groups and folder workspaces as the person's work styles show them. */
export function useWorkStyleWorkspaceList() {
  const repos = useAppStore((s) => s.repos)
  const worktrees = useAllWorktrees()
  const projectGroups = useAppStore((s) => s.projectGroups ?? EMPTY_PROJECT_GROUPS)
  const folderWorkspaces = useAppStore((s) => selectFolderWorkspaces(s))
  const settings = useAppStore((s) => s.settings)
  const projection = useProjectHostSetupProjection()
  return useMemo(
    () =>
      workspaceListForWorkStyles(
        {
          repos,
          worktrees,
          projectGroups,
          projectGrouping: { projects: projection.projects, projectHostSetups: projection.setups },
          folderWorkspaces
        },
        settings
      ),
    [repos, worktrees, projectGroups, projection, folderWorkspaces, settings]
  )
}

/** Main's feed index for the same list: without Code its git rows go with the repos. */
export function useWorkStyleFeedIndex(
  domains: Parameters<typeof indexSidebarFeed>[0],
  repos: Parameters<typeof indexSidebarFeed>[1],
  settings: WorkStyleSettings | null | undefined
): SidebarFeedIndex {
  const foldersOnly = hidesDeveloperChrome(settings)
  return useMemo(() => {
    const index = indexSidebarFeed(domains, repos)
    return foldersOnly
      ? {
          ...index,
          workspaces: index.workspaces.filter((entry) => entry.folderWorkspace),
          worktrees: []
        }
      : index
  }, [domains, repos, foldersOnly])
}
