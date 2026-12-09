import type { Category, Folder, Task } from './types'
import { categoryLabel } from './types'

export interface FolderNode {
  folder: Folder
  depth: number
  children: FolderNode[]
}

const byName = (a: Folder, b: Folder) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) ||
  a.created_at.localeCompare(b.created_at)

/** The nested folder tree of one category, sorted A–Z at every level. */
export function buildFolderTree(folders: Folder[], category: Category): FolderNode[] {
  const inCategory = folders.filter((f) => f.category === category)
  const ids = new Set(inCategory.map((f) => f.id))
  const childrenOf = new Map<string | null, Folder[]>()
  for (const folder of inCategory) {
    // A folder whose parent is missing is shown at the top level instead of vanishing.
    const parent = folder.parent_id && ids.has(folder.parent_id) ? folder.parent_id : null
    const list = childrenOf.get(parent) ?? []
    list.push(folder)
    childrenOf.set(parent, list)
  }
  const build = (parent: string | null, depth: number, seen: Set<string>): FolderNode[] =>
    (childrenOf.get(parent) ?? [])
      .filter((f) => !seen.has(f.id))
      .sort(byName)
      .map((folder) => {
        const nextSeen = new Set(seen).add(folder.id)
        return { folder, depth, children: build(folder.id, depth + 1, nextSeen) }
      })
  return build(null, 0, new Set())
}

/** Depth-first list of a tree (handy for pickers). */
export function flattenTree(nodes: FolderNode[]): FolderNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)])
}

/** Every folder inside `folderId`, at any depth (not including the folder itself). */
export function getDescendantIds(folders: Folder[], folderId: string): Set<string> {
  const result = new Set<string>()
  const queue = [folderId]
  while (queue.length) {
    const current = queue.shift()!
    for (const f of folders) {
      if (f.parent_id === current && !result.has(f.id) && f.id !== folderId) {
        result.add(f.id)
        queue.push(f.id)
      }
    }
  }
  return result
}

/** The chain of folders from the top of the category down to `folderId`. */
export function getFolderPath(folders: Folder[], folderId: string | null): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const path: Folder[] = []
  const seen = new Set<string>()
  let current = folderId ? byId.get(folderId) : undefined
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    path.unshift(current)
    current = current.parent_id ? byId.get(current.parent_id) : undefined
  }
  return path
}

/** "Personal › Science › Biology" */
export function locationLabel(folders: Folder[], category: Category, folderId: string | null): string {
  return [categoryLabel(category), ...getFolderPath(folders, folderId).map((f) => f.name)].join(' › ')
}

export interface MoveTarget {
  category: Category
  parentId: string | null
}

/** True if `folderId` may be moved under `target` (not into itself or one of its subfolders). */
export function canMoveFolder(folders: Folder[], folderId: string, target: MoveTarget): boolean {
  if (target.parentId === null) return true
  if (target.parentId === folderId) return false
  const parent = folders.find((f) => f.id === target.parentId)
  if (!parent || parent.category !== target.category) return false
  return !getDescendantIds(folders, folderId).has(target.parentId)
}

/**
 * Moves a folder (with everything inside it) to a new parent, possibly in the
 * other category. Subfolders and tasks in the moved subtree follow it into the
 * new category. Returns new arrays; the inputs are not changed.
 */
export function applyFolderMove(
  folders: Folder[],
  tasks: Task[],
  folderId: string,
  target: MoveTarget,
): { folders: Folder[]; tasks: Task[] } {
  if (!canMoveFolder(folders, folderId, target)) {
    throw new Error('A folder cannot be moved inside itself or one of its subfolders.')
  }
  const subtree = getDescendantIds(folders, folderId).add(folderId)
  return {
    folders: folders.map((f) => {
      if (f.id === folderId) return { ...f, parent_id: target.parentId, category: target.category }
      if (subtree.has(f.id)) return { ...f, category: target.category }
      return f
    }),
    tasks: tasks.map((t) =>
      t.folder_id && subtree.has(t.folder_id) ? { ...t, category: target.category } : t,
    ),
  }
}

/** What lives directly inside a folder (these are what move up when it is deleted). */
export function folderContents(folders: Folder[], tasks: Task[], folderId: string) {
  return {
    folders: folders.filter((f) => f.parent_id === folderId),
    tasks: tasks.filter((t) => t.folder_id === folderId),
  }
}

/**
 * Deletes a folder and moves its direct contents (subfolders and tasks) up
 * into its parent — or to the top of the category if it had no parent.
 * Deeper levels keep their place inside the moved subfolders.
 */
export function applyFolderDelete(
  folders: Folder[],
  tasks: Task[],
  folderId: string,
): { folders: Folder[]; tasks: Task[] } {
  const target = folders.find((f) => f.id === folderId)
  if (!target) return { folders, tasks }
  return {
    folders: folders
      .filter((f) => f.id !== folderId)
      .map((f) => (f.parent_id === folderId ? { ...f, parent_id: target.parent_id } : f)),
    tasks: tasks.map((t) => (t.folder_id === folderId ? { ...t, folder_id: target.parent_id } : t)),
  }
}
