import { describe, expect, it } from 'vitest'
import { makeTask, NOW } from '../test/fixtures'
import { calendarTitle, heatLevel, monthWeeks, shiftAnchor, tasksByDay, weekDays } from './calendar'
import { toDateKey } from './dates'
import { fileSizeError, MAX_FILE_BYTES, safeStorageName, storagePathFor } from './files'
import { formatClock, formatMinutes } from './format'
import { normalizeUrl, safeHref } from './links'

describe('calendar helpers', () => {
  it('weeks start on Sunday', () => {
    const days = weekDays(NOW).map(toDateKey)
    expect(days[0]).toBe('2026-12-06')
    expect(days[6]).toBe('2026-12-12')
  })

  it('month grid covers the whole month in whole weeks', () => {
    const weeks = monthWeeks(new Date(2026, 11, 1))
    expect(weeks).toHaveLength(5)
    expect(toDateKey(weeks[0][0])).toBe('2026-11-29')
    expect(toDateKey(weeks[4][6])).toBe('2027-01-02')
    expect(monthWeeks(new Date(2026, 1, 1))).toHaveLength(4) // Feb 2026 starts on Sunday
  })

  it('dated tasks show on their date until done, High first', () => {
    const tasks = [
      makeTask({ name: 'low', priority: 'low', due_date: '2026-12-20' }),
      makeTask({ name: 'high', priority: 'high', due_date: '2026-12-20' }),
      makeTask({ name: 'done', due_date: '2026-12-20', completed_at: '2026-12-01T00:00:00Z' }),
    ]
    const map = tasksByDay(tasks, NOW)
    expect([...map.keys()]).toEqual(['2026-12-20'])
    expect(map.get('2026-12-20')!.map((t) => t.name)).toEqual(['high', 'low'])
  })

  it('a task without a date follows today until it is completed, then stays on that day', () => {
    const open = makeTask({ name: 'no date' })
    const nextDay = new Date(2026, 11, 9, 0, 5)
    expect([...tasksByDay([open], NOW).keys()]).toEqual(['2026-12-08'])
    expect([...tasksByDay([open], nextDay).keys()]).toEqual(['2026-12-09'])

    // Completed late in the evening, local time.
    const done = { ...open, completed_at: new Date(2026, 11, 9, 23, 30).toISOString() }
    expect([...tasksByDay([done], new Date(2026, 11, 20, 10)).keys()]).toEqual(['2026-12-09'])
  })

  it('completed tasks come last on their day', () => {
    const done = makeTask({ name: 'done', priority: 'high', completed_at: NOW.toISOString() })
    const open = makeTask({ name: 'open', priority: 'low' })
    const due = makeTask({ name: 'due today', priority: 'low', due_date: '2026-12-08' })
    expect(tasksByDay([done, open, due], NOW).get('2026-12-08')!.map((t) => t.name)).toEqual(['due today', 'open', 'done'])
  })

  it('titles and navigation', () => {
    expect(calendarTitle('year', NOW)).toBe('2026')
    expect(calendarTitle('month', NOW)).toContain('2026')
    expect(calendarTitle('week', new Date(2026, 11, 30))).toMatch(/2026.*2027/)
    expect(toDateKey(shiftAnchor('week', NOW, 1))).toBe('2026-12-15')
    expect(shiftAnchor('month', NOW, -1).getMonth()).toBe(10)
    expect(shiftAnchor('year', NOW, 1).getFullYear()).toBe(2027)
    expect([0, 1, 2, 3, 5].map(heatLevel)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('links', () => {
  it('adds https:// when missing and only allows web addresses', () => {
    expect(normalizeUrl('example.com/page')).toBe('https://example.com/page')
    expect(normalizeUrl('http://example.com')).toBe('http://example.com/')
    expect(normalizeUrl('example.com:8080/x')).toBe('https://example.com:8080/x')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('data:text/html,hi')).toBeNull()
    expect(normalizeUrl('not a link')).toBeNull()
    expect(safeHref('javascript:alert(1)')).toBe('#')
  })
})

describe('files', () => {
  it('allows files up to 50 MB with a friendly message above that', () => {
    expect(fileSizeError({ name: 'ok.pdf', size: MAX_FILE_BYTES })).toBeNull()
    expect(fileSizeError({ name: 'movie.mov', size: 72 * 1024 * 1024 })).toBe(
      '“movie.mov” is 72 MB. Each file can be at most 50 MB.',
    )
  })

  it('stores files in a folder named with the user ID', () => {
    expect(storagePathFor('user-1', 'task-1', 'file-1', 'My Notes (final).pdf')).toBe(
      'user-1/task-1/file-1-My-Notes-final-.pdf',
    )
    expect(safeStorageName('???')).toBe('file')
  })
})

describe('formatting', () => {
  it('durations', () => {
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(45)).toBe('45m')
    expect(formatMinutes(300)).toBe('5h')
    expect(formatMinutes(210)).toBe('3h 30m')
  })

  it('countdown clock', () => {
    expect(formatClock(754_000)).toBe('12:34')
    expect(formatClock(5_000)).toBe('00:05')
    expect(formatClock(3_754_000)).toBe('1:02:34')
    expect(formatClock(1)).toBe('00:01') // rounds up, never shows 00:00 early
  })
})
