import { addDaysKey, daysBetween, parseDateKey, toDateKey } from './dates'

/** 0 → "0m", 45 → "45m", 60 → "1h", 210 → "3h 30m" */
export function formatMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

/** Focused seconds shown as whole minutes (rounded down). */
export function formatFocusSeconds(seconds: number): string {
  return formatMinutes(Math.floor(Math.max(0, seconds) / 60))
}

/** Screen-reader friendly: 210 → "3 hours 30 minutes" */
export function spokenMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const parts: string[] = []
  if (h) parts.push(`${h} ${h === 1 ? 'hour' : 'hours'}`)
  if (m || !h) parts.push(`${m} ${m === 1 ? 'minute' : 'minutes'}`)
  return parts.join(' ')
}

/** Countdown display: 754000 → "12:34", 3754000 → "1:02:34" */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(h ? 2 : 1, '0')
  const ss = String(s).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm.padStart(2, '0')}:${ss}`
}

/** "15:30" → "3:30 PM" (in the device's own style) */
export function formatTimeOfDay(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(2000, 0, 1, h, m)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** Friendly due label: "Today", "Tomorrow · 9:00 AM", "Yesterday", "Fri, Dec 12", "Jan 3, 2028" */
export function formatDue(dueDate: string, dueTime: string | null, now: Date): string {
  const today = toDateKey(now)
  const diff = daysBetween(today, dueDate)
  let label: string
  if (diff === 0) label = 'Today'
  else if (diff === 1) label = 'Tomorrow'
  else if (diff === -1) label = 'Yesterday'
  else {
    const date = parseDateKey(dueDate)
    const sameYear = date.getFullYear() === now.getFullYear()
    label = date.toLocaleDateString(undefined, {
      weekday: Math.abs(diff) < 7 ? 'short' : undefined,
      month: 'short',
      day: 'numeric',
      year: sameYear ? undefined : 'numeric',
    })
  }
  return dueTime ? `${label} · ${formatTimeOfDay(dueTime)}` : label
}

/** "Tuesday, December 8, 2026" */
export function formatLongDate(key: string): string {
  return parseDateKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

/** "Today", "Yesterday", or "Mon, Dec 7" for a date key. */
export function formatDayHeading(key: string, now: Date): string {
  const today = toDateKey(now)
  if (key === today) return 'Today'
  if (key === addDaysKey(today, -1)) return 'Yesterday'
  if (key === addDaysKey(today, 1)) return 'Tomorrow'
  const date = parseDateKey(key)
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}
