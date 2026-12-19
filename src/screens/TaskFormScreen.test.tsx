import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeFolder, makeTask } from '../test/fixtures'
import { mockData, renderScreen } from '../test/render'
import { TaskFormScreen } from './TaskFormScreen'

describe('<TaskFormScreen>', () => {
  it('requires a name', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<TaskFormScreen />, { route: '/tasks/new', path: '/tasks/new' })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByText('Please give the task a name.')).toBeInTheDocument()
    expect(data.createTask).not.toHaveBeenCalled()
  })

  it('locks the priority to High when due soon, but saves the user’s own pick', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<TaskFormScreen />, { route: '/tasks/new', path: '/tasks/new' })

    await user.type(screen.getByLabelText('Name'), 'Essay draft')
    await user.click(screen.getByRole('radio', { name: 'Low' }))

    // Due tomorrow (today is Dec 8 in the tests) → locked.
    fireEvent.change(screen.getByLabelText('Due date (optional)'), { target: { value: '2026-12-09' } })
    expect(screen.getByText('High')).toBeInTheDocument()
    expect(screen.getByText('(due soon)')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Low' })).not.toBeInTheDocument()
    expect(screen.getByText(/Your pick \(Low\) comes back/)).toBeInTheDocument()

    // Moving the date later brings the pick back.
    fireEvent.change(screen.getByLabelText('Due date (optional)'), { target: { value: '2026-12-20' } })
    expect(screen.getByRole('radio', { name: 'Low' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.change(screen.getByLabelText('Due date (optional)'), { target: { value: '2026-12-09' } })
    await user.type(screen.getByLabelText('Hours'), '1')
    await user.type(screen.getByLabelText('Minutes'), '30')
    await user.click(screen.getByRole('button', { name: 'Add task' }))

    expect(data.createTask).toHaveBeenCalledTimes(1)
    const [input, files] = vi.mocked(data.createTask).mock.calls[0]
    expect(input).toMatchObject({
      name: 'Essay draft',
      category: 'personal',
      folder_id: null,
      due_date: '2026-12-09',
      estimate_minutes: 90,
      priority: 'low',
    })
    expect(files).toEqual([])
  })

  it('a "do" date for tomorrow does not lock the priority, and is saved', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<TaskFormScreen />, { route: '/tasks/new', path: '/tasks/new' })
    await user.type(screen.getByLabelText('Name'), 'Laundry')
    fireEvent.change(screen.getByLabelText('Due date (optional)'), { target: { value: '2026-12-09' } })
    expect(screen.getByText('(due soon)')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Do date' }))
    expect(screen.queryByText('(due soon)')).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Medium' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.change(screen.getByLabelText('Do date (optional)'), { target: { value: '2026-12-08' } })
    expect(screen.getByText('(do today)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(vi.mocked(data.createTask).mock.calls[0][0]).toMatchObject({ due_date: '2026-12-08', date_type: 'do' })
  })

  it('a do date can repeat every 2 weeks; a new one rests at Low', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<TaskFormScreen />, { route: '/tasks/new', path: '/tasks/new' })
    await user.type(screen.getByLabelText('Name'), 'Weigh in')
    expect(screen.queryByRole('radio', { name: 'Repeats' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Do date' }))
    await user.click(screen.getByRole('radio', { name: 'Repeats' }))

    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByText('Pick the first do date above.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Do date (optional)'), { target: { value: '2026-12-08' } })
    fireEvent.change(screen.getByLabelText('Repeat every'), { target: { value: '53' } })
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByText(/up to 365 days or 52 weeks/)).toBeInTheDocument()
    expect(data.createTask).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Repeat every'), { target: { value: '2' } })
    // Locked today, but the resting priority can still be chosen.
    expect(screen.getByText('(do today)')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Low' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/^Every 2 weeks\. High on the do date until you check it off, then Low until/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(vi.mocked(data.createTask).mock.calls[0][0]).toMatchObject({
      due_date: '2026-12-08',
      date_type: 'do',
      repeat_days: 14,
      priority: 'low',
    })
  })

  it('switching a repeating task back to a due date stops the repeat', async () => {
    const user = userEvent.setup()
    const task = makeTask({ id: 't1', due_date: '2026-12-20', date_type: 'do', repeat_days: 10 })
    const { data } = renderScreen(<TaskFormScreen />, {
      route: '/tasks/t1/edit',
      path: '/tasks/:id/edit',
      data: mockData({ tasks: [task] }),
    })
    expect(screen.getByLabelText('Repeat every')).toHaveValue(10)
    expect(screen.getByRole('radio', { name: 'Days' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Due date' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(vi.mocked(data.updateTask).mock.calls[0][1]).toMatchObject({ date_type: 'due', repeat_days: null })
  })

  it('validates links and rejects files over 50 MB with a friendly message', async () => {
    const user = userEvent.setup()
    renderScreen(<TaskFormScreen />, { route: '/tasks/new', path: '/tasks/new' })
    await user.type(screen.getByLabelText('Name'), 'Research')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    await user.type(screen.getByLabelText('Link 1 address'), 'javascript:alert(1)')
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    expect(screen.getByText('This doesn’t look like a web address.')).toBeInTheDocument()

    const big = new File(['x'], 'huge-video.mov', { type: 'video/quicktime' })
    Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 })
    const small = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [big, small] } })
    expect(screen.getByRole('alert')).toHaveTextContent('“huge-video.mov” is 60 MB. Each file can be at most 50 MB.')
    expect(screen.getByText('notes.txt')).toBeInTheDocument()
  })

  it('edits an existing task, picking a nested folder', async () => {
    const user = userEvent.setup()
    const task = makeTask({ id: 't1', name: 'Old name', priority: 'high' })
    const folders = [
      makeFolder({ id: 'school', name: 'School', category: 'work' }),
      makeFolder({ id: 'bio', name: 'Biology', category: 'work', parent_id: 'school' }),
    ]
    const { data } = renderScreen(<TaskFormScreen />, {
      route: '/tasks/t1/edit',
      path: '/tasks/:id/edit',
      data: mockData({ tasks: [task], folders }),
    })
    expect(screen.getByLabelText('Name')).toHaveValue('Old name')
    await user.click(screen.getByRole('button', { name: /Category and folder: Personal/ }))
    await user.click(screen.getByRole('radio', { name: 'Biology' }))
    expect(screen.getByRole('button', { name: /Work\/School › School › Biology/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(data.updateTask).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ category: 'work', folder_id: 'bio', priority: 'high' }),
      { add: [], remove: [] },
    )
  })
})
