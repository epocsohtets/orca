import { hidesDeveloperChrome } from '../../../../../../shared/settings/work-styles'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { SidebarListModel, SidebarListModelArgs } from './sidebar-list-model'
import { useSidebarExternalWorktreeCards } from './use-external-worktree-cards'
import { useSidebarHostVisibleScope } from './use-host-visible-scope'
import { useSidebarSectionRows } from './use-section-rows'
import { useSidebarWorktreeSortOrder } from './use-sort-order'
import { useOrderHeldWhileEngaged } from './use-order-hold'
import { useVisibleSidebarWorktrees } from './use-visible-worktrees'

const NO_WORKTREES: Worktree[] = []

export function useWindowSidebarListModel(args: SidebarListModelArgs): SidebarListModel {
  const { filterState, sortBy, repoMap, repos, defaultHostId } = args
  const sortedIds = useOrderHeldWhileEngaged(
    useSidebarWorktreeSortOrder({ repoMap, sortBy }),
    sortBy
  )
  const {
    visibleWorktrees: storeWorktrees,
    pairedDeviceIdsByEnvironment,
    botListedWorktreeIdentities
  } = useVisibleSidebarWorktrees({
    filterState,
    sortBy,
    sortedIds,
    repoMap,
    worktreeLineageById: args.worktreeLineageById,
    defaultHostId,
    agentSendTargetWorktreeId: args.agentSendTargetWorktreeId
  })
  // Without Code the caller passes no repos (workspaceListForWorkStyles); the store's git rows go with them.
  const visibleWorktrees = hidesDeveloperChrome(args.settings) ? NO_WORKTREES : storeWorktrees
  const visibleScope = useSidebarHostVisibleScope({
    filterState,
    defaultHostId,
    repos,
    projectGroups: args.projectGroups,
    folderWorkspaces: args.folderWorkspaces,
    pairedDeviceIdsByEnvironment,
    botListedWorktreeIdentities
  })
  const externalWorktreeCards = useSidebarExternalWorktreeCards({
    repos,
    visibleReposForRows: visibleScope.visibleReposForRows,
    detectedWorktreesByRepo: args.detectedWorktreesByRepo,
    filterRepoIds: filterState.filterRepoIds
  })
  const rowModel = useSidebarSectionRows({
    groupBy: args.groupBy,
    sortBy: args.sortBy,
    projectOrderBy: args.projectOrderBy,
    pinnedDisplayPolicy: args.pinnedDisplayPolicy,
    defaultHostId,
    worktrees: visibleWorktrees,
    repos,
    repoMap,
    worktreeMap: args.worktreeMap,
    worktreeLineageById: args.worktreeLineageById,
    prCache: args.prCache,
    settings: args.settings,
    workspaceStatuses: args.workspaceStatuses,
    effectiveCollapsedGroups: args.collapsedGroups,
    agentSendTargetWorktreeId: args.agentSendTargetWorktreeId,
    projectGrouping: args.projectGrouping,
    visibleReposForRows: visibleScope.visibleReposForRows,
    visibleProjectGroupsForRows: visibleScope.visibleProjectGroupsForRows,
    visibleFolderWorkspacesForRows: visibleScope.visibleFolderWorkspacesForRows,
    importedWorktreesByRepo: externalWorktreeCards.importedWorktreesByRepo,
    newExternalWorktreesInboxByRepo: externalWorktreeCards.newExternalWorktreesInboxByRepo,
    filterRepoIds: filterState.filterRepoIds,
    visibleWorkspaceHostIds: filterState.visibleWorkspaceHostIds,
    workspaceHostScope: filterState.workspaceHostScope
  })
  return { visibleWorktrees, visibleScope, externalWorktreeCards, rowModel }
}
