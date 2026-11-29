/** A task's folder name: its title with the characters a folder name cannot hold blanked out. */
export function taskFolderName(title: string): string {
  return title.replace(/[\\/:*?"<>|]/g, ' ').trim()
}

export type InaxTaskFolderMove = { workspaceId: string; from: string; to: string }

/**
 * Real inAX tasks' folders made under the sample's root (before they had their own) go to `toRoot`, with every
 * file in them. A folder already at the destination is left where it is: nothing is overwritten.
 */
export async function moveInaxTaskFolders(args: {
  fromRoot: string
  toRoot: string
  /** The folder names of my inAX tasks (taskFolderName of each title). */
  inaxFolderNames: ReadonlySet<string>
  workspaces: readonly { id: string; folderPath: string }[]
  exists: (path: string) => Promise<boolean>
  makeDir: (path: string) => Promise<void>
  rename: (from: string, to: string) => Promise<void>
  setFolder: (workspaceId: string, folderPath: string) => Promise<void>
}): Promise<InaxTaskFolderMove[]> {
  const sep = args.fromRoot.includes('\\') ? '\\' : '/'
  const inside = `${args.fromRoot}${sep}`
  const moved: InaxTaskFolderMove[] = []
  for (const workspace of args.workspaces) {
    const name = workspace.folderPath.slice(inside.length)
    if (
      !workspace.folderPath.startsWith(inside) ||
      name.includes(sep) ||
      !args.inaxFolderNames.has(name)
    ) {
      continue
    }
    const to = `${args.toRoot}${sep}${name}`
    if (await args.exists(to)) {
      continue
    }
    await args.makeDir(args.toRoot)
    await args.rename(workspace.folderPath, to)
    await args.setFolder(workspace.id, to)
    moved.push({ workspaceId: workspace.id, from: workspace.folderPath, to })
  }
  return moved
}
