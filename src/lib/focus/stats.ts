import { addDays, parseDateKey, startOfWeek, type DateKey } from '../dates'
import type { FocusEntry, FocusMode } from './engine'

export interface TimeRange {
  start: number
  end: number
}

export function dayRange(key: DateKey): TimeRange {
  const start = parseDateKey(key)
  return { start: start.getTime(), end: addDays(start, 1).getTime() }
}

/** Monday 00:00 → next Monday 00:00 for the week containing `now`. */
export function weekRange(now: Date): TimeRange {
  const start = startOfWeek(now, 1)
  return { start: start.getTime(), end: addDays(start, 7).getTime() }
}

/** Seconds of an entry that fall inside a time range. */
export function overlapSeconds(entry: FocusEntry, range: TimeRange): number {
  const start = Date.parse(entry.started_at)
  const end = Date.parse(entry.ended_at)
  const overlap = Math.min(end, range.end) - Math.max(start, range.start)
  if (overlap <= 0) return 0
  return Math.min(entry.seconds, Math.round(overlap / 1000))
}

export function totalSeconds(entries: FocusEntry[], range: TimeRange): number {
  return entries.reduce((sum, e) => sum + overlapSeconds(e, range), 0)
}

/** Remove duplicates (an entry can be both on the server and still waiting on the device). */
export function uniqueEntries(entries: FocusEntry[]): FocusEntry[] {
  const seen = new Map<string, FocusEntry>()
  for (const entry of entries) seen.set(entry.id, entry)
  return [...seen.values()]
}

export interface TimelineBlock {
  entry: FocusEntry
  /** Position and width as a percentage of the day (0–100). */
  left: number
  width: number
}

export function timelineBlocks(entries: FocusEntry[], key: DateKey): TimelineBlock[] {
  const range = dayRange(key)
  const length = range.end - range.start
  return entries
    .map((entry) => {
      const start = Math.max(Date.parse(entry.started_at), range.start)
      const end = Math.min(Date.parse(entry.ended_at), range.end)
      return { entry, start, end }
    })
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start)
    .map(({ entry, start, end }) => ({
      entry,
      left: ((start - range.start) / length) * 100,
      width: Math.max(0.3, ((end - start) / length) * 100),
    }))
}

export interface SessionGroup {
  sessionId: string
  taskId: string | null
  taskName: string | null
  mode: FocusMode
  start: number
  end: number
  /** Seconds inside the range that was asked for. */
  seconds: number
  rounds: number
  entries: FocusEntry[]
}

/** Groups entries that touch `range` into sessions, earliest first. */
export function groupSessions(entries: FocusEntry[], range: TimeRange): SessionGroup[] {
  const groups = new Map<string, SessionGroup>()
  for (const entry of entries) {
    const seconds = overlapSeconds(entry, range)
    if (seconds <= 0) continue
    const start = Date.parse(entry.started_at)
    const end = Date.parse(entry.ended_at)
    const group = groups.get(entry.session_id)
    if (group) {
      group.entries.push(entry)
      group.seconds += seconds
      group.start = Math.min(group.start, start)
      group.end = Math.max(group.end, end)
    } else {
      groups.set(entry.session_id, {
        sessionId: entry.session_id,
        taskId: entry.task_id,
        taskName: entry.task_name,
        mode: entry.mode,
        start,
        end,
        seconds,
        rounds: 0,
        entries: [entry],
      })
    }
  }
  return [...groups.values()]
    .map((g) => ({ ...g, rounds: new Set(g.entries.map((e) => e.round ?? 1)).size }))
    .sort((a, b) => a.start - b.start)
}
