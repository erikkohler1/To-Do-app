import { KEYS, readJSON, writeJSON } from '../storage'
import type { FocusMode, PomodoroSettings } from './engine'
import { clampInt, DEFAULT_ROUNDS, DEFAULT_TIMER_MINUTES, LIMITS } from './prefill'
import { isSceneId, type SceneId } from './scenes'

/** Focus choices remembered on this device. */
export interface FocusPrefs {
  mode: FocusMode
  timerMinutes: number
  pomodoro: PomodoroSettings
  background: SceneId
}

export const DEFAULT_POMODORO: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  rounds: DEFAULT_ROUNDS,
}

export const DEFAULT_PREFS: FocusPrefs = {
  mode: 'timer',
  timerMinutes: DEFAULT_TIMER_MINUTES,
  pomodoro: DEFAULT_POMODORO,
  background: 'mountains',
}

/** Repairs anything odd loaded from storage. */
export function sanitizePrefs(raw: unknown): FocusPrefs {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<FocusPrefs>
  const p = (v.pomodoro && typeof v.pomodoro === 'object' ? v.pomodoro : {}) as Partial<PomodoroSettings>
  return {
    mode: v.mode === 'pomodoro' ? 'pomodoro' : 'timer',
    timerMinutes: clampInt(v.timerMinutes ?? DEFAULT_TIMER_MINUTES, LIMITS.timer.min, LIMITS.timer.max),
    pomodoro: {
      focusMinutes: clampInt(p.focusMinutes ?? 25, LIMITS.focus.min, LIMITS.focus.max),
      shortBreakMinutes: clampInt(p.shortBreakMinutes ?? 5, LIMITS.break.min, LIMITS.break.max),
      longBreakMinutes: clampInt(p.longBreakMinutes ?? 15, LIMITS.break.min, LIMITS.break.max),
      rounds: clampInt(p.rounds ?? DEFAULT_ROUNDS, LIMITS.rounds.min, LIMITS.rounds.max),
    },
    background: isSceneId(v.background) ? v.background : DEFAULT_PREFS.background,
  }
}

export function loadFocusPrefs(): FocusPrefs {
  return sanitizePrefs(readJSON(KEYS.focusPrefs, null))
}

export function saveFocusPrefs(prefs: FocusPrefs): void {
  writeJSON(KEYS.focusPrefs, prefs)
}
