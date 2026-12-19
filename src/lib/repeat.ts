import { addDaysKey, daysBetween, toDateKey, type DateKey } from './dates'
import type { Task } from './types'

/** Longest repeat the form and the database accept. */
export const MAX_REPEAT_DAYS = 365

/** Only tasks with a "do" date repeat. */
export function isRepeating(
  task: Pick<Task, 'due_date' | 'date_type' | 'repeat_days'>,
): task is { due_date: DateKey; date_type: 'do'; repeat_days: number } {
  return task.date_type === 'do' && !!task.due_date && !!task.repeat_days
}

/**
 * The next do date after checking a repeating task off. It keeps to the
 * original rhythm (checking off late doesn't shift it) and is always after
 * today. Checking off early skips the upcoming date.
 */
export function nextRepeatDate(doDate: DateKey, repeatDays: number, now: Date): DateKey {
  const daysLate = Math.max(0, daysBetween(doDate, toDateKey(now)))
  const steps = Math.floor(daysLate / repeatDays) + 1
  return addDaysKey(doDate, steps * repeatDays)
}

/** 1 → "Every day", 7 → "Every week", 14 → "Every 2 weeks", 10 → "Every 10 days" */
export function formatRepeat(repeatDays: number): string {
  if (repeatDays === 1) return 'Every day'
  if (repeatDays === 7) return 'Every week'
  return repeatDays % 7 === 0 ? `Every ${repeatDays / 7} weeks` : `Every ${repeatDays} days`
}
