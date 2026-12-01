import { describe, expect, it } from 'vitest'
import { hidesDeveloperChrome, workspaceListScope, workspaceListForWorkStyles } from './work-styles'

describe('developer-only chrome', () => {
  it('is hidden only for an explicit choice without Code, and "show all" restores it', () => {
    expect(hidesDeveloperChrome({ workStyles: ['web', 'meetings'] })).toBe(true)
    expect(hidesDeveloperChrome({ workStyles: ['web', 'meetings'], showAllSettings: true })).toBe(
      false
    )
    expect(hidesDeveloperChrome({ workStyles: ['web', 'code'] })).toBe(false)
    expect(hidesDeveloperChrome({ workStyles: [] })).toBe(false)
    expect(hidesDeveloperChrome(null)).toBe(false)
  })
})

describe('the sidebar workspace list by work style', () => {
  const list = {
    repos: [{ id: 'orca' }],
    worktrees: [{ id: 'orca::main' }],
    projectGrouping: { projects: [{ id: 'orca' }], projectHostSetups: [{ id: 'orca-local' }] },
    projectGroups: [
      { id: 'work', parentGroupId: null },
      { id: 'meetings', parentGroupId: 'team' },
      { id: 'team', parentGroupId: null },
      { id: 'code-only', parentGroupId: null }
    ],
    folderWorkspaces: [
      { id: 'task', projectGroupId: 'work' },
      { id: 'meeting', projectGroupId: 'meetings' }
    ]
  }

  it('without Code keeps task and meeting workspaces with their groups, and no code project', () => {
    const settings = { workStyles: ['web' as const, 'meetings' as const] }
    const shown = workspaceListForWorkStyles(list, settings)
    expect(shown.folderWorkspaces.map((workspace) => workspace.id)).toEqual(['task', 'meeting'])
    expect(shown.projectGroups.map((group) => group.id)).toEqual(['work', 'meetings', 'team'])
    expect(shown.repos).toEqual([])
    expect(shown.worktrees).toEqual([])
    expect(shown.projectGrouping).toEqual({ projects: [], projectHostSetups: [] })
    expect(workspaceListScope(settings, 2)).toBe('folders')
    expect(workspaceListScope(settings, 0)).toBe('none')
  })

  it('with Code, or with "show all", is the whole list', () => {
    for (const settings of [
      { workStyles: ['web' as const, 'code' as const] },
      { workStyles: ['web' as const], showAllSettings: true }
    ]) {
      expect(workspaceListForWorkStyles(list, settings)).toBe(list)
      expect(workspaceListScope(settings, 0)).toBe('all')
    }
  })
})
