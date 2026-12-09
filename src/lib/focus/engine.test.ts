import { describe, expect, it } from 'vitest'
import {
  advance,
  endSession,
  extend,
  isFocusSession,
  pause,
  remainingMs,
  resume,
  secondsIfEndedNow,
  skipBreak,
  startSession,
  type FocusEntry,
  type FocusSession,
  type StartOptions,
} from './engine'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 8, 9, 0) // any fixed moment

let n = 0
const ids = () => `id-${++n}`

const timerOptions = (minutes: number): StartOptions => ({
  mode: 'timer',
  timerMinutes: minutes,
  pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds: 4 },
  taskId: 'task-1',
  taskName: 'Essay',
})

const pomodoroOptions = (rounds: number): StartOptions => ({
  mode: 'pomodoro',
  timerMinutes: 25,
  pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds },
  taskId: 'task-1',
  taskName: 'Essay',
})

const secondsOf = (entries: FocusEntry[]) => entries.reduce((s, e) => s + e.seconds, 0)

/** Simulates closing the app and opening it again: the session goes through JSON. */
const reload = (s: FocusSession): FocusSession => JSON.parse(JSON.stringify(s))

describe('timestamp-based timer', () => {
  it('counts down from real timestamps, not ticks', () => {
    const s = startSession(timerOptions(25), T0, 'session')
    expect(remainingMs(s, T0)).toBe(25 * MIN)
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN)
    expect(remainingMs(s, T0 + 99 * MIN)).toBe(0)
  })

  it('stays correct after a refresh / switching apps', () => {
    const s = startSession(timerOptions(25), T0, 'session')
    const restored = reload(s)
    expect(isFocusSession(restored)).toBe(true)
    expect(remainingMs(restored, T0 + 7 * MIN)).toBe(18 * MIN)

    // Came back long after it ended: it finishes at the right moment.
    const result = advance(restored, T0 + 3 * 60 * MIN, ids)
    expect(result.session).toBeNull()
    expect(result.summary).toMatchObject({ focusedSeconds: 25 * 60, completedRounds: 1, endedEarly: false })
    expect(result.summary!.endedAt).toBe(T0 + 25 * MIN)
    expect(result.newEntries).toHaveLength(1)
    expect(result.newEntries[0]).toMatchObject({
      session_id: 'session',
      task_id: 'task-1',
      task_name: 'Essay',
      mode: 'timer',
      round: null,
      seconds: 1500,
      ended_early: false,
      started_at: new Date(T0).toISOString(),
      ended_at: new Date(T0 + 25 * MIN).toISOString(),
    })
  })

  it('does nothing until the phase is over', () => {
    const s = startSession(timerOptions(25), T0)
    const result = advance(s, T0 + 24 * MIN, ids)
    expect(result.session).toBe(s)
    expect(result.newEntries).toEqual([])
  })

  it('pause stops the clock; paused time is never counted', () => {
    let s = startSession(timerOptions(25), T0, 'session')
    const p = pause(s, T0 + 10 * MIN, ids)
    s = p.session!
    expect(p.newEntries).toHaveLength(1)
    expect(p.newEntries[0].seconds).toBe(600)

    // An hour later, still paused: nothing moves.
    expect(remainingMs(s, T0 + 70 * MIN)).toBe(15 * MIN)
    s = resume(reload(s), T0 + 70 * MIN)
    const done = advance(s, T0 + 200 * MIN, ids)
    expect(done.summary!.focusedSeconds).toBe(25 * 60)
    expect(done.newEntries).toHaveLength(1)
    expect(done.newEntries[0].started_at).toBe(new Date(T0 + 70 * MIN).toISOString())
    expect(done.newEntries[0].ended_at).toBe(new Date(T0 + 85 * MIN).toISOString())
  })

  it('skips stretches shorter than one minute', () => {
    let s = startSession(timerOptions(25), T0)
    const first = pause(s, T0 + 50_000, ids) // 50 seconds
    expect(first.newEntries).toEqual([])
    s = resume(first.session!, T0 + 5 * MIN)
    const second = pause(s, T0 + 5 * MIN + 60_000, ids) // exactly 1 minute
    expect(second.newEntries).toHaveLength(1)
    expect(second.newEntries[0].seconds).toBe(60)
  })

  it('+5 minutes extends the current countdown', () => {
    const s = startSession(timerOptions(25), T0)
    const extended = extend(s, T0 + 20 * MIN).session!
    expect(remainingMs(extended, T0 + 20 * MIN)).toBe(10 * MIN)
    const done = advance(extended, T0 + 40 * MIN, ids)
    expect(done.summary!.focusedSeconds).toBe(30 * 60)
  })

  it('ending early saves the current stretch, marked as ended early', () => {
    const s = startSession(timerOptions(25), T0, 'session')
    expect(secondsIfEndedNow(s, T0 + 12 * MIN + 30_000)).toBe(750)
    const ended = endSession(s, T0 + 12 * MIN + 30_000, ids)
    expect(ended.session).toBeNull()
    expect(ended.newEntries).toHaveLength(1)
    expect(ended.newEntries[0]).toMatchObject({ seconds: 750, ended_early: true })
    expect(ended.summary).toMatchObject({ focusedSeconds: 750, completedRounds: 0, endedEarly: true })
  })

  it('ending within the first minute saves nothing', () => {
    const s = startSession(timerOptions(25), T0)
    expect(secondsIfEndedNow(s, T0 + 30_000)).toBe(0)
    expect(endSession(s, T0 + 30_000, ids).newEntries).toEqual([])
  })
})

describe('pomodoro', () => {
  it('runs focus → short break → … → long break after every 4th round, with no break after the last', () => {
    let s = startSession(pomodoroOptions(5), T0, 'session')
    const entries: FocusEntry[] = []
    const at = (minutes: number) => {
      const r = advance(s, T0 + minutes * MIN, ids)
      entries.push(...r.newEntries)
      if (r.session) s = r.session
      return r
    }

    at(25)
    expect(s).toMatchObject({ phase: 'shortBreak', round: 1, completedRounds: 1 })
    at(30)
    expect(s).toMatchObject({ phase: 'focus', round: 2 }) // next round starts on its own
    // Rounds 2–4 with short breaks between: round 4 ends at 30 + 25 + 5 + 25 + 5 + 25 = 115.
    at(115)
    expect(s).toMatchObject({ phase: 'longBreak', round: 4, completedRounds: 4 })
    expect(remainingMs(s, T0 + 115 * MIN)).toBe(15 * MIN)
    at(130)
    expect(s).toMatchObject({ phase: 'focus', round: 5 })
    const end = at(155)
    expect(end.session).toBeNull()
    expect(end.summary).toMatchObject({ completedRounds: 5, totalRounds: 5, focusedSeconds: 5 * 25 * 60, endedEarly: false })
    expect(end.summary!.endedAt).toBe(T0 + 155 * MIN) // no break after the final round

    // Breaks are never counted: 5 entries of exactly 25 minutes, one per round.
    expect(entries.map((e) => e.round)).toEqual([1, 2, 3, 4, 5])
    expect(entries.every((e) => e.seconds === 1500 && e.mode === 'pomodoro')).toBe(true)
  })

  it('catches up correctly after being away for a long time', () => {
    const s = startSession(pomodoroOptions(3), T0, 'session')
    const r = advance(reload(s), T0 + 10 * 60 * MIN, ids)
    expect(r.session).toBeNull()
    expect(r.newEntries).toHaveLength(3)
    expect(secondsOf(r.newEntries)).toBe(3 * 25 * 60)
    expect(r.summary!.endedAt).toBe(T0 + (25 + 5 + 25 + 5 + 25) * MIN)
  })

  it('skip break starts the next round right away', () => {
    let s = startSession(pomodoroOptions(2), T0)
    s = advance(s, T0 + 26 * MIN, ids).session!
    expect(s.phase).toBe('shortBreak')
    s = skipBreak(s, T0 + 26 * MIN, ids).session!
    expect(s).toMatchObject({ phase: 'focus', round: 2 })
    expect(remainingMs(s, T0 + 26 * MIN)).toBe(25 * MIN)
  })

  it('+5 minutes works on a focus round but not on a break', () => {
    let s = startSession(pomodoroOptions(2), T0)
    s = extend(s, T0 + MIN).session!
    expect(remainingMs(s, T0 + MIN)).toBe(29 * MIN)
    s = advance(s, T0 + 31 * MIN, ids).session!
    expect(s.phase).toBe('shortBreak')
    const onBreak = extend(s, T0 + 31 * MIN).session!
    expect(onBreak.phaseDurationMs).toBe(s.phaseDurationMs)
    // The extension only applied to that round.
    const next = advance(onBreak, T0 + 35 * MIN, ids).session!
    expect(next.phaseDurationMs).toBe(25 * MIN)
  })

  it('pausing during a break records nothing and the break waits', () => {
    let s = startSession(pomodoroOptions(2), T0)
    s = advance(s, T0 + 25 * MIN, ids).session!
    const p = pause(s, T0 + 27 * MIN, ids)
    expect(p.newEntries).toEqual([])
    expect(remainingMs(p.session!, T0 + 90 * MIN)).toBe(3 * MIN)
  })

  it('ending during a break keeps the finished rounds and adds no new entry', () => {
    let s = startSession(pomodoroOptions(3), T0)
    const first = advance(s, T0 + 26 * MIN, ids)
    s = first.session!
    const ended = endSession(s, T0 + 27 * MIN, ids)
    expect(ended.newEntries).toEqual([])
    expect(ended.summary).toMatchObject({ completedRounds: 1, totalRounds: 3, focusedSeconds: 1500, endedEarly: true })
  })
})
