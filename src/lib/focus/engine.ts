/**
 * The focus timer, as pure functions on a plain object.
 *
 * Everything is based on real timestamps (milliseconds since 1970), never on
 * counting ticks. To know where the timer is, we compare the stored
 * timestamps with "now". That keeps it correct after switching apps, locking
 * the phone or refreshing the page: the session object is saved on the device
 * and `advance()` catches up on whatever happened in the meantime.
 *
 * Focus history: every continuous stretch of focus becomes one entry. A pause,
 * a break or the end of a round closes the current stretch. Stretches shorter
 * than one minute are skipped. Breaks and paused time are never counted.
 */
import { uuid } from '../uuid'

export type FocusMode = 'timer' | 'pomodoro'
export type Phase = 'focus' | 'shortBreak' | 'longBreak'

export interface PomodoroSettings {
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  rounds: number
}

/** One continuous stretch of focus — one row in the focus_entries table. */
export interface FocusEntry {
  id: string
  session_id: string
  task_id: string | null
  task_name: string | null
  mode: FocusMode
  round: number | null
  started_at: string
  ended_at: string
  seconds: number
  ended_early: boolean
}

export interface FocusSession {
  id: string
  taskId: string | null
  taskName: string | null
  mode: FocusMode
  totalRounds: number
  focusMs: number
  shortBreakMs: number
  longBreakMs: number
  phase: Phase
  /** 1-based round number (always 1 in Timer mode). */
  round: number
  /** Planned length of the current phase, including any +5 minute extensions. */
  phaseDurationMs: number
  /** Time already run in this phase before the current running stretch. */
  elapsedBeforeMs: number
  /** When the current running stretch began; null while paused. */
  runningSince: number | null
  /** Start of the current focus stretch (null during breaks and pauses). */
  stretchStart: number | null
  completedRounds: number
  startedAt: number
  /** Entries this session has produced so far (for the summary). */
  entries: FocusEntry[]
}

export interface FocusSummary {
  sessionId: string
  taskId: string | null
  taskName: string | null
  mode: FocusMode
  focusedSeconds: number
  completedRounds: number
  totalRounds: number
  endedEarly: boolean
  endedAt: number
}

export interface StepResult {
  /** The updated session, or null when it has finished. */
  session: FocusSession | null
  /** Entries created by this step — these need saving. */
  newEntries: FocusEntry[]
  /** Set when the session finished during this step. */
  summary: FocusSummary | null
}

export const MINUTE_MS = 60_000
/** Stretches shorter than this are not saved. */
export const MIN_ENTRY_MS = MINUTE_MS
/** A long break comes after every 4th round. */
export const LONG_BREAK_EVERY = 4
export const EXTEND_MINUTES = 5

type IdFactory = () => string

export interface StartOptions {
  mode: FocusMode
  timerMinutes: number
  pomodoro: PomodoroSettings
  taskId: string | null
  taskName: string | null
}

export function startSession(options: StartOptions, now: number, id: string = uuid()): FocusSession {
  const isPomodoro = options.mode === 'pomodoro'
  const focusMs = (isPomodoro ? options.pomodoro.focusMinutes : options.timerMinutes) * MINUTE_MS
  return {
    id,
    taskId: options.taskId,
    taskName: options.taskName,
    mode: options.mode,
    totalRounds: isPomodoro ? options.pomodoro.rounds : 1,
    focusMs,
    shortBreakMs: isPomodoro ? options.pomodoro.shortBreakMinutes * MINUTE_MS : 0,
    longBreakMs: isPomodoro ? options.pomodoro.longBreakMinutes * MINUTE_MS : 0,
    phase: 'focus',
    round: 1,
    phaseDurationMs: focusMs,
    elapsedBeforeMs: 0,
    runningSince: now,
    stretchStart: now,
    completedRounds: 0,
    startedAt: now,
    entries: [],
  }
}

export function isPaused(session: FocusSession): boolean {
  return session.runningSince === null
}

export function isBreak(phase: Phase): boolean {
  return phase !== 'focus'
}

export function elapsedInPhase(session: FocusSession, now: number): number {
  const running = session.runningSince === null ? 0 : Math.max(0, now - session.runningSince)
  return session.elapsedBeforeMs + running
}

export function remainingMs(session: FocusSession, now: number): number {
  return Math.max(0, session.phaseDurationMs - elapsedInPhase(session, now))
}

/** Builds an entry for a stretch, or null if it is shorter than a minute. */
export function makeEntry(
  session: FocusSession,
  start: number,
  end: number,
  endedEarly: boolean,
  newId: IdFactory = uuid,
): FocusEntry | null {
  if (end - start < MIN_ENTRY_MS) return null
  return {
    id: newId(),
    session_id: session.id,
    task_id: session.taskId,
    task_name: session.taskName,
    mode: session.mode,
    round: session.mode === 'pomodoro' ? session.round : null,
    started_at: new Date(start).toISOString(),
    ended_at: new Date(end).toISOString(),
    seconds: Math.round((end - start) / 1000),
    ended_early: endedEarly,
  }
}

function summarize(session: FocusSession, endedAt: number, endedEarly: boolean): FocusSummary {
  return {
    sessionId: session.id,
    taskId: session.taskId,
    taskName: session.taskName,
    mode: session.mode,
    focusedSeconds: session.entries.reduce((sum, e) => sum + e.seconds, 0),
    completedRounds: session.completedRounds,
    totalRounds: session.totalRounds,
    endedEarly,
    endedAt,
  }
}

/**
 * Catches the session up to `now`: closes finished phases, starts breaks and
 * the next rounds automatically, and finishes the session after the last
 * round (there is no break after the final round). Works no matter how much
 * time has passed, e.g. after the phone was locked for an hour.
 */
export function advance(session: FocusSession, now: number, newId: IdFactory = uuid): StepResult {
  let s = session
  const newEntries: FocusEntry[] = []
  while (s.runningSince !== null) {
    const phaseEnd = s.runningSince + (s.phaseDurationMs - s.elapsedBeforeMs)
    if (now < phaseEnd) break

    if (s.phase === 'focus') {
      const entry = makeEntry(s, s.stretchStart ?? s.runningSince, phaseEnd, false, newId)
      if (entry) newEntries.push(entry)
      const entries = entry ? [...s.entries, entry] : s.entries
      const completedRounds = s.completedRounds + 1
      if (s.round >= s.totalRounds) {
        const finished: FocusSession = {
          ...s,
          entries,
          completedRounds,
          elapsedBeforeMs: s.phaseDurationMs,
          runningSince: null,
          stretchStart: null,
        }
        return { session: null, newEntries, summary: summarize(finished, phaseEnd, false) }
      }
      const long = s.round % LONG_BREAK_EVERY === 0
      s = {
        ...s,
        entries,
        completedRounds,
        phase: long ? 'longBreak' : 'shortBreak',
        phaseDurationMs: long ? s.longBreakMs : s.shortBreakMs,
        elapsedBeforeMs: 0,
        runningSince: phaseEnd,
        stretchStart: null,
      }
    } else {
      // Break over: the next round starts automatically.
      s = {
        ...s,
        phase: 'focus',
        round: s.round + 1,
        phaseDurationMs: s.focusMs,
        elapsedBeforeMs: 0,
        runningSince: phaseEnd,
        stretchStart: phaseEnd,
      }
    }
  }
  return { session: s, newEntries, summary: null }
}

/** Pause: closes the current focus stretch (paused time is never counted). */
export function pause(session: FocusSession, now: number, newId: IdFactory = uuid): StepResult {
  const caught = advance(session, now, newId)
  const s = caught.session
  if (!s || s.runningSince === null) return caught
  const newEntries = [...caught.newEntries]
  let entries = s.entries
  if (s.phase === 'focus') {
    const entry = makeEntry(s, s.stretchStart ?? s.runningSince, now, false, newId)
    if (entry) {
      newEntries.push(entry)
      entries = [...entries, entry]
    }
  }
  return {
    session: {
      ...s,
      entries,
      elapsedBeforeMs: s.elapsedBeforeMs + (now - s.runningSince),
      runningSince: null,
      stretchStart: null,
    },
    newEntries,
    summary: null,
  }
}

/** Resume: a new focus stretch starts now. */
export function resume(session: FocusSession, now: number): FocusSession {
  if (session.runningSince !== null) return session
  return { ...session, runningSince: now, stretchStart: session.phase === 'focus' ? now : null }
}

/** Skip the current break and start the next round right away. */
export function skipBreak(session: FocusSession, now: number, newId: IdFactory = uuid): StepResult {
  const caught = advance(session, now, newId)
  const s = caught.session
  if (!s || s.phase === 'focus') return caught
  return {
    ...caught,
    session: {
      ...s,
      phase: 'focus',
      round: s.round + 1,
      phaseDurationMs: s.focusMs,
      elapsedBeforeMs: 0,
      runningSince: now,
      stretchStart: now,
    },
  }
}

/** +5 minutes on the current countdown / focus round (not on breaks). */
export function extend(
  session: FocusSession,
  now: number,
  minutes: number = EXTEND_MINUTES,
  newId: IdFactory = uuid,
): StepResult {
  const caught = advance(session, now, newId)
  const s = caught.session
  if (!s || s.phase !== 'focus') return caught
  return { ...caught, session: { ...s, phaseDurationMs: s.phaseDurationMs + minutes * MINUTE_MS } }
}

/** End the session now. The current stretch is saved (if at least a minute) and marked as ended early. */
export function endSession(session: FocusSession, now: number, newId: IdFactory = uuid): StepResult {
  const caught = advance(session, now, newId)
  const s = caught.session
  if (!s) return caught
  const newEntries = [...caught.newEntries]
  let entries = s.entries
  if (s.phase === 'focus' && s.runningSince !== null) {
    const entry = makeEntry(s, s.stretchStart ?? s.runningSince, now, true, newId)
    if (entry) {
      newEntries.push(entry)
      entries = [...entries, entry]
    }
  }
  return { session: null, newEntries, summary: summarize({ ...s, entries }, now, true) }
}

/** Seconds that will be saved if the session is ended right now (for the confirmation). */
export function secondsIfEndedNow(session: FocusSession, now: number): number {
  const result = endSession(session, now, () => 'preview')
  return result.summary?.focusedSeconds ?? 0
}

/** Loose check that something loaded from the device is a usable session. */
export function isFocusSession(value: unknown): value is FocusSession {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<FocusSession>
  return (
    typeof v.id === 'string' &&
    (v.mode === 'timer' || v.mode === 'pomodoro') &&
    (v.phase === 'focus' || v.phase === 'shortBreak' || v.phase === 'longBreak') &&
    typeof v.round === 'number' &&
    typeof v.totalRounds === 'number' &&
    typeof v.phaseDurationMs === 'number' &&
    typeof v.elapsedBeforeMs === 'number' &&
    typeof v.focusMs === 'number' &&
    (v.runningSince === null || typeof v.runningSince === 'number') &&
    Array.isArray(v.entries)
  )
}
