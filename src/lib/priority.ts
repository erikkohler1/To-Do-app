import { addDaysKey, dueDateTime, toDateKey } from './dates'
import type { Priority, Task } from './types'

/** The parts of a task the priority rules look at. */
export type PriorityInput = Pick<Task, 'priority' | 'due_date' | 'date_type' | 'due_time' | 'completed_at'>

/** Sort rank: High first. */
export const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

export const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' }

/**
 * Forced-high rule: an unfinished task due today, tomorrow, or already past is
 * always High, whatever the user picked. A "do" date only counts from the day
 * itself, not the day before. Worked out from `now` in the
 * device's local time zone, so it changes on its own as days pass.
 */
export function isForcedHigh(task: Omit<PriorityInput, 'priority'>, now: Date): boolean {
  if (task.completed_at || !task.due_date) return false
  const today = toDateKey(now)
  return task.due_date <= (task.date_type === 'do' ? today : addDaysKey(today, 1))
}

/** The priority to use for sorting and colors everywhere in the app. */
export function effectivePriority(task: PriorityInput, now: Date): Priority {
  return isForcedHigh(task, now) ? 'high' : task.priority
}

/**
 * Overdue = not done and the due moment has passed: the due date is before
 * today, or it is today with a due time that has already gone by.
 */
export function isOverdue(task: Omit<PriorityInput, 'priority'>, now: Date): boolean {
  if (task.completed_at || !task.due_date) return false
  const today = toDateKey(now)
  if (task.due_date < today) return true
  if (task.due_date === today && task.due_time) {
    return now.getTime() >= dueDateTime(task.due_date, task.due_time).getTime()
  }
  return false
}

/** Why the priority is locked, or null when the user's own pick applies. */
export function priorityLockReason(
  task: Omit<PriorityInput, 'priority'>,
  now: Date,
): 'overdue' | 'due soon' | 'do today' | null {
  if (!isForcedHigh(task, now)) return null
  if (isOverdue(task, now)) return 'overdue'
  return task.date_type === 'do' ? 'do today' : 'due soon'
}

export function comparePriority(a: Priority, b: Priority): number {
  return PRIORITY_RANK[a] - PRIORITY_RANK[b]
}
