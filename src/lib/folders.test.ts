import { describe, expect, it } from 'vitest'
import { makeFolder, makeTask } from '../test/fixtures'
import {
  applyFolderDelete,
  applyFolderMove,
  buildFolderTree,
  canMoveFolder,
  flattenTree,
  folderContents,
  getDescendantIds,
  getFolderPath,
  locationLabel,
} from './folders'

// Personal
// ├── Science
// │   ├── Biology
// │   │   └── Cells
// │   └── Chemistry
// └── Art
const folders = [
  makeFolder({ id: 'science', name: 'Science' }),
  makeFolder({ id: 'biology', name: 'Biology', parent_id: 'science' }),
  makeFolder({ id: 'cells', name: 'Cells', parent_id: 'biology' }),
  makeFolder({ id: 'chemistry', name: 'Chemistry', parent_id: 'science' }),
  makeFolder({ id: 'art', name: 'Art' }),
  makeFolder({ id: 'job', name: 'Job', category: 'work' }),
]

describe('nested folders', () => {
  it('builds a tree sorted A–Z at every level, any depth', () => {
    const tree = buildFolderTree(folders, 'personal')
    expect(tree.map((n) => n.folder.name)).toEqual(['Art', 'Science'])
    expect(tree[1].children.map((n) => n.folder.name)).toEqual(['Biology', 'Chemistry'])
    expect(tree[1].children[0].children[0].folder.name).toBe('Cells')
    expect(tree[1].children[0].children[0].depth).toBe(2)
    expect(flattenTree(tree).map((n) => n.folder.id)).toEqual(['art', 'science', 'biology', 'cells', 'chemistry'])
    expect(buildFolderTree(folders, 'work').map((n) => n.folder.id)).toEqual(['job'])
  })

  it('finds every folder inside a folder', () => {
    expect([...getDescendantIds(folders, 'science')].sort()).toEqual(['biology', 'cells', 'chemistry'])
    expect(getDescendantIds(folders, 'cells').size).toBe(0)
  })

  it('shows the full path', () => {
    expect(getFolderPath(folders, 'cells').map((f) => f.name)).toEqual(['Science', 'Biology', 'Cells'])
    expect(locationLabel(folders, 'personal', 'cells')).toBe('Personal › Science › Biology › Cells')
    expect(locationLabel(folders, 'work', null)).toBe('Work/School')
  })

  it('never lets a folder move inside itself or its own subfolders', () => {
    expect(canMoveFolder(folders, 'science', { category: 'personal', parentId: 'science' })).toBe(false)
    expect(canMoveFolder(folders, 'science', { category: 'personal', parentId: 'cells' })).toBe(false)
    expect(canMoveFolder(folders, 'biology', { category: 'personal', parentId: 'art' })).toBe(true)
    expect(canMoveFolder(folders, 'biology', { category: 'work', parentId: null })).toBe(true)
    // The parent must be in the category you picked.
    expect(canMoveFolder(folders, 'biology', { category: 'work', parentId: 'art' })).toBe(false)
    expect(() => applyFolderMove(folders, [], 'science', { category: 'personal', parentId: 'cells' })).toThrow()
  })

  it('moving a folder to the other category takes its subfolders and tasks along', () => {
    const tasks = [
      makeTask({ id: 't-cells', folder_id: 'cells' }),
      makeTask({ id: 't-art', folder_id: 'art' }),
    ]
    const result = applyFolderMove(folders, tasks, 'biology', { category: 'work', parentId: 'job' })
    const byId = Object.fromEntries(result.folders.map((f) => [f.id, f]))
    expect(byId.biology).toMatchObject({ parent_id: 'job', category: 'work' })
    expect(byId.cells).toMatchObject({ parent_id: 'biology', category: 'work' })
    expect(byId.chemistry.category).toBe('personal')
    expect(result.tasks.find((t) => t.id === 't-cells')!.category).toBe('work')
    expect(result.tasks.find((t) => t.id === 't-art')!.category).toBe('personal')
  })

  it('deleting a folder moves its tasks and subfolders up into its parent', () => {
    const tasks = [
      makeTask({ id: 'in-biology', folder_id: 'biology' }),
      makeTask({ id: 'in-cells', folder_id: 'cells' }),
      makeTask({ id: 'done-in-biology', folder_id: 'biology', completed_at: '2026-01-01T00:00:00Z' }),
    ]
    expect(folderContents(folders, tasks, 'biology').tasks).toHaveLength(2)
    expect(folderContents(folders, tasks, 'biology').folders.map((f) => f.id)).toEqual(['cells'])

    const result = applyFolderDelete(folders, tasks, 'biology')
    expect(result.folders.some((f) => f.id === 'biology')).toBe(false)
    expect(result.folders.find((f) => f.id === 'cells')!.parent_id).toBe('science')
    expect(result.tasks.find((t) => t.id === 'in-biology')!.folder_id).toBe('science')
    expect(result.tasks.find((t) => t.id === 'done-in-biology')!.folder_id).toBe('science')
    // Deeper levels stay where they were inside the moved folders.
    expect(result.tasks.find((t) => t.id === 'in-cells')!.folder_id).toBe('cells')
  })

  it('deleting a top-level folder moves its contents to the category itself', () => {
    const tasks = [makeTask({ id: 'in-science', folder_id: 'science' })]
    const result = applyFolderDelete(folders, tasks, 'science')
    expect(result.tasks[0].folder_id).toBeNull()
    expect(result.tasks[0].category).toBe('personal')
    expect(result.folders.filter((f) => f.parent_id === null).map((f) => f.id).sort()).toEqual([
      'art',
      'biology',
      'chemistry',
      'job',
    ])
  })
})
