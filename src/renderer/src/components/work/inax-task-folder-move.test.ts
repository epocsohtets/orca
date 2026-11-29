import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { mkdir, rename, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { moveInaxTaskFolders, taskFolderName } from './inax-task-folder-move'

describe('moving real inAX task folders out of the sample root', () => {
  it('moves only my inAX tasks’ folders, with their files, and overwrites nothing', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'inax-move-'))
    const sample = path.join(root, 'orca-sample-tasks')
    const inax = path.join(root, 'inax-tasks')
    const real = taskFolderName('[시험] 11월 정산: 자료')
    for (const name of [real, 'Sample task', 'Already moved']) {
      mkdirSync(path.join(sample, name), { recursive: true })
    }
    writeFileSync(path.join(sample, real, '11월-정산.xlsx'), 'mine')
    mkdirSync(path.join(inax, 'Already moved'), { recursive: true })
    const folders: Record<string, string> = {}

    const moved = await moveInaxTaskFolders({
      fromRoot: sample,
      toRoot: inax,
      inaxFolderNames: new Set([real, 'Already moved']),
      workspaces: [real, 'Sample task', 'Already moved'].map((name) => ({
        id: name,
        folderPath: path.join(sample, name)
      })),
      exists: (target) =>
        stat(target).then(
          () => true,
          () => false
        ),
      makeDir: (target) => mkdir(target, { recursive: true }).then(() => undefined),
      rename,
      setFolder: async (id, folderPath) => {
        folders[id] = folderPath
      }
    })

    expect(moved.map((entry) => entry.workspaceId)).toEqual([real])
    expect(readFileSync(path.join(inax, real, '11월-정산.xlsx'), 'utf8')).toBe('mine')
    expect(existsSync(path.join(sample, real))).toBe(false)
    expect(folders).toEqual({ [real]: path.join(inax, real) })
    expect(existsSync(path.join(sample, 'Sample task'))).toBe(true)
    expect(existsSync(path.join(sample, 'Already moved'))).toBe(true)
  })
})
