import { describe, expect, it } from 'vitest'
import { prefillRounds, prefillTimerMinutes, remainingMinutes } from './prefill'

describe('focus prefill', () => {
  it('remaining time = estimate minus focus already logged, rounded up to whole minutes', () => {
    expect(remainingMinutes(120, 30 * 60)).toBe(90)
    expect(remainingMinutes(60, 59 * 60 + 30)).toBe(1)
    expect(remainingMinutes(60, 0)).toBe(60)
  })

  it('no estimate → null; nothing left → 0', () => {
    expect(remainingMinutes(null, 0)).toBeNull()
    expect(remainingMinutes(0, 0)).toBeNull()
    expect(remainingMinutes(60, 60 * 60)).toBe(0)
    expect(remainingMinutes(60, 2 * 60 * 60)).toBe(0)
  })

  it('timer: uses the remaining time, capped at 240 minutes', () => {
    expect(prefillTimerMinutes(90)).toBe(90)
    expect(prefillTimerMinutes(1)).toBe(1)
    expect(prefillTimerMinutes(500)).toBe(240)
  })

  it('timer: 25 minutes when there is no estimate or no time left', () => {
    expect(prefillTimerMinutes(null)).toBe(25)
    expect(prefillTimerMinutes(0)).toBe(25)
  })

  it('pomodoro: enough rounds to cover the remaining time (rounded up, max 12)', () => {
    expect(prefillRounds(90, 25)).toBe(4) // 3.6 → 4
    expect(prefillRounds(75, 25)).toBe(3)
    expect(prefillRounds(10, 25)).toBe(1)
    expect(prefillRounds(100, 50)).toBe(2)
    expect(prefillRounds(1000, 25)).toBe(12)
  })

  it('pomodoro: 4 rounds when there is no estimate or no time left', () => {
    expect(prefillRounds(null, 25)).toBe(4)
    expect(prefillRounds(0, 25)).toBe(4)
  })
})
