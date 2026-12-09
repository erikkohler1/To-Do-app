/** Allowed ranges for the focus setup screen (in minutes / rounds). */
export const LIMITS = {
  timer: { min: 1, max: 240 },
  focus: { min: 1, max: 120 },
  break: { min: 1, max: 60 },
  rounds: { min: 1, max: 12 },
} as const

export const DEFAULT_TIMER_MINUTES = 25
export const DEFAULT_ROUNDS = 4
export const TIMER_PRESETS = [15, 25, 45, 60] as const

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

/**
 * Minutes still left on a task: its estimate minus focus time already logged,
 * rounded up to whole minutes. null = no estimate; 0 = nothing left.
 */
export function remainingMinutes(estimateMinutes: number | null, focusedSeconds: number): number | null {
  if (estimateMinutes === null || estimateMinutes <= 0) return null
  const remainingSeconds = estimateMinutes * 60 - Math.max(0, focusedSeconds)
  if (remainingSeconds <= 0) return 0
  return Math.ceil(remainingSeconds / 60)
}

/** Timer length to start with: the remaining time (max 240), or 25 if there is none. */
export function prefillTimerMinutes(remaining: number | null): number {
  if (!remaining) return DEFAULT_TIMER_MINUTES
  return clampInt(remaining, LIMITS.timer.min, LIMITS.timer.max)
}

/** Pomodoro rounds to cover the remaining time (rounded up, max 12), or 4 if there is none. */
export function prefillRounds(remaining: number | null, focusMinutes: number): number {
  if (!remaining) return DEFAULT_ROUNDS
  const perRound = clampInt(focusMinutes, LIMITS.focus.min, LIMITS.focus.max)
  return clampInt(Math.ceil(remaining / perRound), LIMITS.rounds.min, LIMITS.rounds.max)
}
