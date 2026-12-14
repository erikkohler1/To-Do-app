import {
  addDays,
  addMonths,
  addYears,
  startOfMonth,
  startOfWeek,
  toDateKey,
  type DateKey,
} from './dates'
import { compareTasks } from './today'
import type { Task } from './types'

export type CalendarView = 'week' | 'month' | 'year'

/** The 7 days (Sunday → Saturday) of the week containing `anchor`. */
export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor, 0)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Weeks (Sunday-first rows) covering the month of `anchor`. 4–6 rows. */
export function monthWeeks(anchor: Date): Date[][] {
  const first = startOfMonth(anchor)
  const start = startOfWeek(first, 0)
  const weeks: Date[][] = []
  let cursor = start
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)))
    cursor = addDays(cursor, 7)
  } while (cursor.getMonth() === first.getMonth())
  return weeks
}

/**
 * The day a task sits on in the calendar, or null when it is not shown.
 * - With a date: that date, until it is done (then it leaves the calendar).
 * - Without a date: today, moving along every day until it is done. Then it
 *   stays on the day it was completed.
 */
export function calendarDay(task: Task, now: Date): DateKey | null {
  if (task.due_date) return task.completed_at ? null : task.due_date
  return toDateKey(task.completed_at ? new Date(task.completed_at) : now)
}

/**
 * Tasks grouped by their calendar day. Each day's list is sorted High first
 * (effective priority), then by time, with completed tasks at the end.
 */
export function tasksByDay(tasks: Task[], now: Date): Map<DateKey, Task[]> {
  const map = new Map<DateKey, Task[]>()
  for (const task of tasks) {
    const day = calendarDay(task, now)
    if (!day) continue
    const list = map.get(day) ?? []
    list.push(task)
    map.set(day, list)
  }
  for (const list of map.values()) {
    list.sort((a, b) => Number(!!a.completed_at) - Number(!!b.completed_at) || compareTasks(a, b, now))
  }
  return map
}

/** Move the visible period back (-1) or forward (+1). */
export function shiftAnchor(view: CalendarView, anchor: Date, direction: -1 | 1): Date {
  if (view === 'week') return addDays(anchor, 7 * direction)
  if (view === 'month') return addMonths(anchor, direction)
  return addYears(anchor, direction)
}

/** Header title like Google Calendar: "December 2026", "Nov – Dec 2026", "2026". */
export function calendarTitle(view: CalendarView, anchor: Date): string {
  if (view === 'year') return String(anchor.getFullYear())
  if (view === 'month') {
    return anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  }
  const days = weekDays(anchor)
  const first = days[0]
  const last = days[6]
  if (first.getMonth() === last.getMonth()) {
    return first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  }
  const short = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' })
  if (first.getFullYear() === last.getFullYear()) {
    return `${short(first)} – ${short(last)} ${last.getFullYear()}`
  }
  return `${short(first)} ${first.getFullYear()} – ${short(last)} ${last.getFullYear()}`
}

/** Shade level 0–4 for the year view's heat map. */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
}

export function isToday(date: Date, now: Date): boolean {
  return toDateKey(date) === toDateKey(now)
}
