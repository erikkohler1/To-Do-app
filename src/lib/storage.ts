/** Small, crash-proof wrappers around localStorage (device-only settings). */

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked (e.g. private browsing) — the app still works, it just won't remember.
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

/** All the keys this app uses on the device, in one place. */
export const KEYS = {
  theme: 'tt.theme',
  collapsed: 'tt.collapsed',
  completedOpen: 'tt.completedOpen',
  calendarView: 'tt.calendarView',
  lastLocation: 'tt.lastLocation',
  focusPrefs: 'tt.focusPrefs',
  focusSession: (userId: string) => `tt.focusSession.${userId}`,
  focusQueue: (userId: string) => `tt.focusQueue.${userId}`,
} as const
