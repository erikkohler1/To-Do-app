import { describe, expect, it } from 'vitest'
import { makeTask, NOW } from '../test/fixtures'
import { effectivePriority } from './priority'
import { formatRepeat, isRepeating, nextRepeatDate } from './repeat'

describe('repeating tasks', () => {
  it('moves to the next date and keeps the original rhythm', () => {
    expect(nextRepeatDate('2026-12-08', 14, NOW)).toBe('2026-12-22') // on the day
    expect(nextRepeatDate('2026-12-05', 14, NOW)).toBe('2026-12-19') // 3 days late
    expect(nextRepeatDate('2026-11-24', 14, NOW)).toBe('2026-12-22') // a whole repeat late
    expect(nextRepeatDate('2026-10-01', 1, NOW)).toBe('2026-12-09') // daily, long ignored
    expect(nextRepeatDate('2026-12-10', 14, NOW)).toBe('2026-12-24') // checked off early
  })

  it('is High on its day until checked off, then Low until the next one', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-08', date_type: 'do', repeat_days: 14 })
    expect(effectivePriority(task, NOW)).toBe('high')
    const next = { ...task, due_date: nextRepeatDate('2026-12-08', 14, NOW) }
    expect(effectivePriority(next, NOW)).toBe('low')
    expect(effectivePriority(next, new Date(2026, 11, 21, 23))).toBe('low')
    expect(effectivePriority(next, new Date(2026, 11, 22, 0, 1))).toBe('high')
  })

  it('only do dates repeat', () => {
    expect(isRepeating(makeTask({ due_date: '2026-12-08', date_type: 'do', repeat_days: 7 }))).toBe(true)
    expect(isRepeating(makeTask({ due_date: '2026-12-08', date_type: 'due', repeat_days: 7 }))).toBe(false)
    expect(isRepeating(makeTask({ due_date: '2026-12-08', date_type: 'do' }))).toBe(false)
  })

  it('wording', () => {
    expect([1, 7, 10, 14].map(formatRepeat)).toEqual(['Every day', 'Every week', 'Every 10 days', 'Every 2 weeks'])
  })
})
