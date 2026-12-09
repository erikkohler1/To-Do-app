import { addDays, dueDateTime, startOfWeek, toDateKey } from './dates'
import { buildFolderTree, type FolderNode } from './folders'
import { effectivePriority, PRIORITY_RANK } from './priority'
import type { Category, Folder, Task } from './types'
import { CATEGORIES } from './types'

export interface TaskGroup {
  /** Stable key, also used to remember collapsed groups: "cat:personal" or "folder:<id>" */
  key: string
  kind: 'category' | 'folder'
  name: string
  depth: number
  /** Tasks directly in this group, already sorted. */
  tasks: Task[]
  children: TaskGroup[]
  /** Unfinished tasks in this group and everything inside it. */
  taskCount: number
  /** Sum of estimates of unfinished tasks in this group and everything inside it. */
  totalMinutes: number
  /** The part of totalMinutes that is due by the end of this week (overdue included). */
  dueThisWeekMinutes: number
}

/**
 * Sort order inside a group: High → Medium → Low (effective priority), then
 * soonest due first. Tasks with no due date come after dated tasks of the
 * same priority. Ties keep the order they were created in.
 */
export function compareTasks(a: Task, b: Task, now: Date): number {
  const byPriority = PRIORITY_RANK[effectivePriority(a, now)] - PRIORITY_RANK[effectivePriority(b, now)]
  if (byPriority) return byPriority
  if (a.due_date && b.due_date) {
    const byDue =
      dueDateTime(a.due_date, a.due_time).getTime() - dueDateTime(b.due_date, b.due_time).getTime()
    if (byDue) return byDue
  } else if (a.due_date) return -1
  else if (b.due_date) return 1
  return a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name)
}

export function sortTasks(tasks: Task[], now: Date): Task[] {
  return [...tasks].sort((a, b) => compareTasks(a, b, now))
}

/** Last day (Sunday) of the Monday–Sunday week containing `now`, as a date key. */
export function endOfWeekKey(now: Date): string {
  return toDateKey(addDays(startOfWeek(now, 1), 6))
}

/** Due by the end of this week (Monday–Sunday), including overdue tasks. */
export function isDueThisWeek(task: Task, now: Date): boolean {
  return !!task.due_date && task.due_date <= endOfWeekKey(now)
}

/**
 * Builds the Today tab: Personal / Work/School, then nested folders.
 * Only unfinished tasks count. Folders with no unfinished tasks anywhere
 * inside them are left out, and so are empty categories.
 */
export function buildTodayGroups(tasks: Task[], folders: Folder[], now: Date): TaskGroup[] {
  const open = tasks.filter((t) => !t.completed_at)
  const folderIds = new Set(folders.map((f) => f.id))
  const tasksByFolder = new Map<string, Task[]>()
  const looseByCategory = new Map<Category, Task[]>()
  for (const task of open) {
    if (task.folder_id && folderIds.has(task.folder_id)) {
      const list = tasksByFolder.get(task.folder_id) ?? []
      list.push(task)
      tasksByFolder.set(task.folder_id, list)
    } else {
      const list = looseByCategory.get(task.category) ?? []
      list.push(task)
      looseByCategory.set(task.category, list)
    }
  }

  const finish = (
    base: Omit<TaskGroup, 'taskCount' | 'totalMinutes' | 'dueThisWeekMinutes'>,
  ): TaskGroup => {
    const own = base.tasks
    const ownMinutes = own.reduce((sum, t) => sum + (t.estimate_minutes ?? 0), 0)
    const ownWeek = own
      .filter((t) => isDueThisWeek(t, now))
      .reduce((sum, t) => sum + (t.estimate_minutes ?? 0), 0)
    return {
      ...base,
      taskCount: own.length + base.children.reduce((s, c) => s + c.taskCount, 0),
      totalMinutes: ownMinutes + base.children.reduce((s, c) => s + c.totalMinutes, 0),
      dueThisWeekMinutes: ownWeek + base.children.reduce((s, c) => s + c.dueThisWeekMinutes, 0),
    }
  }

  const fromNode = (node: FolderNode): TaskGroup =>
    finish({
      key: `folder:${node.folder.id}`,
      kind: 'folder',
      name: node.folder.name,
      depth: node.depth + 1,
      tasks: sortTasks(tasksByFolder.get(node.folder.id) ?? [], now),
      children: node.children.map(fromNode).filter((g) => g.taskCount > 0),
    })

  return CATEGORIES.map(({ id, label }) =>
    finish({
      key: `cat:${id}`,
      kind: 'category',
      name: label,
      depth: 0,
      tasks: sortTasks(looseByCategory.get(id) ?? [], now),
      children: buildFolderTree(folders, id)
        .map(fromNode)
        .filter((g) => g.taskCount > 0),
    }),
  ).filter((g) => g.taskCount > 0)
}

/** Completed tasks, most recently completed first. */
export function completedTasks(tasks: Task[]): Task[] {
  return tasks
    .filter((t) => t.completed_at)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
}
