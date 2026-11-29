import { describe, expect, it, vi } from 'vitest'

vi.mock('@/store', () => ({ useAppStore: {} }))
vi.mock('@/lib/workspace/activation/worktree-activation', () => ({}))
vi.mock('@/lib/bot-group-catalog', () => ({}))
vi.mock('sonner', () => ({ toast: {} }))

import { taskIdOfRoom, taskRoomId } from './work-task-workspace'
import {
  ownTaskFolderName,
  ownTaskWorkspaceId,
  taskIdOfWorkspace
} from './work-task-workspace-owner'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

describe('a task and its workspace', () => {
  it('a room tab names its task; a bot group room names none', () => {
    expect(taskIdOfRoom(taskRoomId('report'))).toBe('report')
    expect(taskIdOfRoom('group-1')).toBeNull()
  })

  it('only the workspace made for a task is that task', () => {
    const loops = { report: { workspaceId: 'w1' }, notStarted: {} }
    expect(taskIdOfWorkspace(loops, folderWorkspaceKey('w1'))).toBe('report')
    expect(taskIdOfWorkspace(loops, folderWorkspaceKey('w2'))).toBeNull()
    expect(taskIdOfWorkspace(loops, null)).toBeNull()
  })

  it('two tasks of one title never share a workspace', () => {
    const parent = '/work/inax-tasks'
    const loops = {
      t300: { startedAt: 1, workspaceId: 'w1', folder: `${parent}/[시험] 사내 위키 목차 개편` },
      // Made before each task had its own folder: the same folder and workspace as t300.
      t188: { startedAt: 2, workspaceId: 'w1', folder: `${parent}/[시험] 사내 위키 목차 개편` }
    }
    expect(ownTaskFolderName(loops, 't188', '[시험] 사내 위키 목차 개편', parent)).toBe(
      '[시험] 사내 위키 목차 개편 (2)'
    )
    expect(ownTaskFolderName(loops, 't300', '[시험] 사내 위키 목차 개편', parent)).toBe(
      '[시험] 사내 위키 목차 개편'
    )
    expect(ownTaskWorkspaceId(loops, 't300')).toBe('w1')
    expect(ownTaskWorkspaceId(loops, 't188')).toBeUndefined()
    expect(taskIdOfWorkspace(loops, folderWorkspaceKey('w1'))).toBe('t300')
  })
})
