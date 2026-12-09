import { describe, expect, it } from 'vitest'
import type { FocusEntry } from './engine'
import { dayRange, groupSessions, timelineBlocks, totalSeconds, uniqueEntries, weekRange } from './stats'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString()

const entry = (id: string, session: string, start: string, end: string, round: number | null = null): FocusEntry => ({
  id,
  session_id: session,
  task_id: null,
  task_name: 'Reading',
  mode: round ? 'pomodoro' : 'timer',
  round,
  started_at: start,
  ended_at: end,
  seconds: Math.round((Date.parse(end) - Date.parse(start)) / 1000),
  ended_early: false,
})

describe('focus history stats', () => {
  const entries = [
    entry('1', 's1', at(8, 9), at(8, 9, 25), 1),
    entry('2', 's1', at(8, 9, 30), at(8, 9, 55), 2),
    entry('3', 's2', at(7, 14), at(7, 14, 45)),
    entry('4', 's3', at(6, 23, 30), at(7, 0, 30)), // crosses midnight Sunday → Monday
  ]

  it('totals today and this week (Monday to Sunday)', () => {
    const now = new Date(2026, 11, 8, 12)
    expect(totalSeconds(entries, dayRange('2026-12-08'))).toBe(50 * 60)
    // Monday Dec 7 starts the week; only the half hour after midnight counts.
    expect(totalSeconds(entries, weekRange(now))).toBe((50 + 45 + 30) * 60)
  })

  it('groups entries into sessions', () => {
    const sessions = groupSessions(entries, dayRange('2026-12-08'))
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({ sessionId: 's1', seconds: 3000, rounds: 2 })
  })

  it('places blocks on a 24-hour timeline', () => {
    const blocks = timelineBlocks(entries, '2026-12-08')
    expect(blocks).toHaveLength(2)
    expect(blocks[0].left).toBeCloseTo((9 / 24) * 100)
    expect(blocks[0].width).toBeCloseTo((25 / 1440) * 100)
  })

  it('removes duplicates (saved and still waiting)', () => {
    expect(uniqueEntries([...entries, entries[0]])).toHaveLength(4)
  })
})
