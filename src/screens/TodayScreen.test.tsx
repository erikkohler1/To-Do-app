import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeFolder, makeTask } from '../test/fixtures'
import { mockData, renderScreen } from '../test/render'
import { TodayScreen } from './TodayScreen'

describe('<TodayScreen>', () => {
  it('shows a friendly empty state', () => {
    renderScreen(<TodayScreen />)
    expect(screen.getByText('Nothing to do yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /add a task/i })).toHaveAttribute('href', '/tasks/new')
  })

  it('groups tasks by category and nested folder with time totals', () => {
    const folders = [
      makeFolder({ id: 'school', name: 'School', category: 'work' }),
      makeFolder({ id: 'bio', name: 'Biology', category: 'work', parent_id: 'school' }),
    ]
    const tasks = [
      makeTask({ name: 'Lab report', category: 'work', folder_id: 'bio', estimate_minutes: 120, due_date: '2026-12-10' }),
      makeTask({ name: 'Read chapter', category: 'work', folder_id: 'bio', estimate_minutes: 90, due_date: '2026-12-01' }),
      makeTask({ name: 'Flashcards', category: 'work', folder_id: 'bio', estimate_minutes: 90 }),
      makeTask({ name: 'Groceries', category: 'personal' }),
    ]
    renderScreen(<TodayScreen />, { data: mockData({ tasks, folders }) })

    expect(screen.getByRole('button', { name: /Personal/ })).toBeInTheDocument()
    const biology = screen.getByRole('button', { name: /Biology/ })
    expect(biology).toHaveTextContent('Biology · 5h total · 3h 30m due this week')

    // High (overdue, forced) first, then by due date, then undated.
    const names = screen.getAllByRole('link').map((a) => a.textContent)
    expect(names.indexOf('Read chapter')).toBeLessThan(names.indexOf('Lab report'))
    expect(names.indexOf('Lab report')).toBeLessThan(names.indexOf('Flashcards'))

    expect(screen.getByText('Overdue')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Start focus on/ })).toHaveLength(4)
  })

  it('collapses a folder and remembers it on the device', async () => {
    const user = userEvent.setup()
    const folders = [makeFolder({ id: 'home', name: 'Home' })]
    const tasks = [makeTask({ name: 'Water plants', folder_id: 'home' })]
    renderScreen(<TodayScreen />, { data: mockData({ tasks, folders }) })

    const header = screen.getByRole('button', { name: /^Home/ })
    expect(header).toHaveAttribute('aria-expanded', 'true')
    await user.click(header)
    expect(header).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Water plants')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('tt.collapsed')!)).toEqual({ 'folder:home': true })
  })

  it('keeps completed tasks in a collapsed section where they can be un-completed', async () => {
    const user = userEvent.setup()
    const done = makeTask({ id: 'done-1', name: 'Old essay', completed_at: '2026-12-01T10:00:00Z' })
    const { data } = renderScreen(<TodayScreen />, { data: mockData({ tasks: [done] }) })

    expect(screen.getByText('All done — nice work!')).toBeInTheDocument()
    const section = screen.getByRole('button', { name: /Completed/ })
    expect(section).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Old essay')).not.toBeInTheDocument()

    await user.click(section)
    const row = screen.getByText('Old essay').closest('li')!
    await user.click(within(row).getByRole('checkbox', { name: /as not done/ }))
    expect(data.setTaskCompleted).toHaveBeenCalledWith('done-1', false)
  })
})
