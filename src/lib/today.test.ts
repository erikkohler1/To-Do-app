import { describe, expect, it } from 'vitest'
import { makeFolder, makeTask, NOW } from '../test/fixtures'
import { buildTodayGroups, compareTasks, completedTasks, endOfWeekKey, sortTasks } from './today'

describe('Today sorting', () => {
  it('sorts High, Medium, Low by effective priority, then soonest due date', () => {
    const lowFar = makeTask({ name: 'low far', priority: 'low', due_date: '2026-12-20' })
    const forced = makeTask({ name: 'low but due tomorrow', priority: 'low', due_date: '2026-12-09' })
    const highLater = makeTask({ name: 'high later', priority: 'high', due_date: '2026-12-30' })
    const highNoDate = makeTask({ name: 'high no date', priority: 'high' })
    const medium = makeTask({ name: 'medium', priority: 'medium', due_date: '2026-12-15' })
    const mediumNoDate = makeTask({ name: 'medium no date', priority: 'medium' })

    const sorted = sortTasks([mediumNoDate, lowFar, highNoDate, medium, highLater, forced], NOW)
    expect(sorted.map((t) => t.name)).toEqual([
      'low but due tomorrow', // forced High, due soonest
      'high later',
      'high no date', // no due date after dated tasks of the same priority
      'medium',
      'medium no date',
      'low far',
    ])
  })

  it('on the same day, a task with a time comes before one without', () => {
    const allDay = makeTask({ priority: 'high', due_date: '2026-12-20' })
    const morning = makeTask({ priority: 'high', due_date: '2026-12-20', due_time: '09:00' })
    expect(compareTasks(morning, allDay, NOW)).toBeLessThan(0)
  })
})

describe('Today grouping', () => {
  const folders = [
    makeFolder({ id: 'school', name: 'School', category: 'work' }),
    makeFolder({ id: 'biology', name: 'Biology', category: 'work', parent_id: 'school' }),
    makeFolder({ id: 'empty', name: 'Empty', category: 'work' }),
    makeFolder({ id: 'home', name: 'Home', category: 'personal' }),
  ]

  it('groups by category, then nested folders; tasks without a folder sit under the category', () => {
    const tasks = [
      makeTask({ name: 'Loose personal', category: 'personal' }),
      makeTask({ name: 'Clean', category: 'personal', folder_id: 'home' }),
      makeTask({ name: 'Lab report', category: 'work', folder_id: 'biology' }),
    ]
    const groups = buildTodayGroups(tasks, folders, NOW)
    expect(groups.map((g) => g.name)).toEqual(['Personal', 'Work/School'])

    const personal = groups[0]
    expect(personal.tasks.map((t) => t.name)).toEqual(['Loose personal'])
    expect(personal.children.map((c) => c.name)).toEqual(['Home'])

    const work = groups[1]
    expect(work.tasks).toEqual([])
    expect(work.children.map((c) => c.name)).toEqual(['School']) // "Empty" folder is hidden
    expect(work.children[0].children[0].name).toBe('Biology')
    expect(work.children[0].children[0].tasks[0].name).toBe('Lab report')
    expect(work.children[0].children[0].key).toBe('folder:biology')
  })

  it('leaves out completed tasks and empty categories', () => {
    const tasks = [makeTask({ category: 'work', completed_at: '2026-12-01T00:00:00Z' })]
    expect(buildTodayGroups(tasks, folders, NOW)).toEqual([])
  })

  it('adds up estimates (with nested folders) and how much is due this week', () => {
    // This week (Mon–Sun) is Dec 7–13; overdue counts as due this week.
    const tasks = [
      makeTask({ category: 'work', folder_id: 'biology', estimate_minutes: 120, due_date: '2026-12-10' }),
      makeTask({ category: 'work', folder_id: 'biology', estimate_minutes: 90, due_date: '2026-12-01' }),
      makeTask({ category: 'work', folder_id: 'biology', estimate_minutes: 60, due_date: '2026-12-14' }),
      makeTask({ category: 'work', folder_id: 'biology', estimate_minutes: 30 }),
      makeTask({ category: 'work', folder_id: 'school', estimate_minutes: 45, due_date: '2026-12-13' }),
      makeTask({ category: 'work', folder_id: 'school', estimate_minutes: 999, completed_at: '2026-12-01T00:00:00Z' }),
    ]
    const work = buildTodayGroups(tasks, folders, NOW)[0]
    const school = work.children[0]
    const biology = school.children[0]

    expect(biology.totalMinutes).toBe(300) // 5h
    expect(biology.dueThisWeekMinutes).toBe(210) // 3h 30m
    expect(school.totalMinutes).toBe(345)
    expect(school.dueThisWeekMinutes).toBe(255)
    expect(work.taskCount).toBe(5)
  })

  it('shows a task whose folder no longer exists directly under its category', () => {
    const tasks = [makeTask({ name: 'Orphan', category: 'personal', folder_id: 'gone' })]
    expect(buildTodayGroups(tasks, folders, NOW)[0].tasks[0].name).toBe('Orphan')
  })

  it('the week ends on Sunday', () => {
    expect(endOfWeekKey(NOW)).toBe('2026-12-13')
    expect(endOfWeekKey(new Date(2026, 11, 13, 22, 0))).toBe('2026-12-13')
    expect(endOfWeekKey(new Date(2026, 11, 14, 1, 0))).toBe('2026-12-20')
  })

  it('lists completed tasks newest first', () => {
    const a = makeTask({ name: 'a', completed_at: '2026-12-01T00:00:00Z' })
    const b = makeTask({ name: 'b', completed_at: '2026-12-05T00:00:00Z' })
    const c = makeTask({ name: 'c' })
    expect(completedTasks([a, b, c]).map((t) => t.name)).toEqual(['b', 'a'])
  })
})
