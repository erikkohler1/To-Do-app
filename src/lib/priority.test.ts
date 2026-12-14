import { afterEach, describe, expect, it } from 'vitest'
import { makeTask, NOW } from '../test/fixtures'
import { toDateKey } from './dates'
import { effectivePriority, isForcedHigh, isOverdue, priorityLockReason } from './priority'

describe('forced-high rule', () => {
  it('forces High for an unfinished task due today', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-08' })
    expect(isForcedHigh(task, NOW)).toBe(true)
    expect(effectivePriority(task, NOW)).toBe('high')
    expect(priorityLockReason(task, NOW)).toBe('due soon')
  })

  it('forces High for a task due tomorrow', () => {
    const task = makeTask({ priority: 'medium', due_date: '2026-12-09' })
    expect(effectivePriority(task, NOW)).toBe('high')
    expect(isOverdue(task, NOW)).toBe(false)
  })

  it('forces High and marks Overdue when the due date has passed', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-01' })
    expect(effectivePriority(task, NOW)).toBe('high')
    expect(isOverdue(task, NOW)).toBe(true)
    expect(priorityLockReason(task, NOW)).toBe('overdue')
  })

  it('keeps the user’s own pick for tasks due the day after tomorrow or later', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-10' })
    expect(isForcedHigh(task, NOW)).toBe(false)
    expect(effectivePriority(task, NOW)).toBe('low')
    expect(priorityLockReason(task, NOW)).toBeNull()
  })

  it('keeps the user’s pick when there is no due date', () => {
    expect(effectivePriority(makeTask({ priority: 'low' }), NOW)).toBe('low')
  })

  it('never forces completed tasks, and they are never overdue', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-11-01', completed_at: '2026-11-02T00:00:00Z' })
    expect(effectivePriority(task, NOW)).toBe('low')
    expect(isOverdue(task, NOW)).toBe(false)
  })

  it('the user’s pick comes back when the due date moves later', () => {
    const task = makeTask({ priority: 'medium', due_date: '2026-12-08' })
    expect(effectivePriority(task, NOW)).toBe('high')
    const moved = { ...task, due_date: '2026-12-20' }
    expect(effectivePriority(moved, NOW)).toBe('medium')
  })

  it('a "do" date forces High on the day itself, not the day before', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-09', date_type: 'do' })
    expect(effectivePriority(task, new Date(2026, 11, 8, 23, 59))).toBe('low')
    expect(priorityLockReason(task, new Date(2026, 11, 8, 23, 59))).toBeNull()
    const thatDay = new Date(2026, 11, 9, 0, 1)
    expect(effectivePriority(task, thatDay)).toBe('high')
    expect(priorityLockReason(task, thatDay)).toBe('do today')
    // Missed it: stays High and shows Overdue until it is done or moved.
    expect(effectivePriority(task, new Date(2026, 11, 10, 9, 0))).toBe('high')
    expect(isOverdue(task, new Date(2026, 11, 10, 9, 0))).toBe(true)
  })

  it('updates on its own as days pass', () => {
    const task = makeTask({ priority: 'low', due_date: '2026-12-10' })
    const lateTuesday = new Date(2026, 11, 8, 23, 59)
    const earlyWednesday = new Date(2026, 11, 9, 0, 1)
    expect(effectivePriority(task, lateTuesday)).toBe('low')
    expect(effectivePriority(task, earlyWednesday)).toBe('high')
    expect(isOverdue(task, new Date(2026, 11, 10, 23, 0))).toBe(false)
    expect(isOverdue(task, new Date(2026, 11, 11, 0, 0))).toBe(true)
  })

  it('a task due today with a time becomes Overdue once that time passes', () => {
    const task = makeTask({ due_date: '2026-12-08', due_time: '09:30' })
    expect(isOverdue(task, new Date(2026, 11, 8, 9, 0))).toBe(false)
    expect(isOverdue(task, new Date(2026, 11, 8, 9, 30))).toBe(true)
    expect(priorityLockReason(task, new Date(2026, 11, 8, 9, 0))).toBe('due soon')
  })

  describe('uses the device’s local time zone', () => {
    const original = process.env.TZ
    afterEach(() => {
      process.env.TZ = original
    })

    it('the same moment can be a different "today" in different places', () => {
      // 2026-12-08 at 20:00 UTC is still Dec 8 in Los Angeles but already Dec 9 in Auckland.
      const moment = new Date(Date.UTC(2026, 11, 8, 20, 0))
      const task = makeTask({ priority: 'low', due_date: '2026-12-10' })

      process.env.TZ = 'America/Los_Angeles'
      expect(toDateKey(moment)).toBe('2026-12-08')
      expect(effectivePriority(task, moment)).toBe('low')

      process.env.TZ = 'Pacific/Auckland'
      expect(toDateKey(moment)).toBe('2026-12-09')
      expect(effectivePriority(task, moment)).toBe('high')
    })
  })
})
