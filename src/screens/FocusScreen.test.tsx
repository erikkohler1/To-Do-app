import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeTask } from '../test/fixtures'
import { mockData, mockFocus, renderScreen } from '../test/render'
import { FocusScreen } from './FocusScreen'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  loadFocusEntries: vi.fn(async () => []),
}))

describe('<FocusScreen>', () => {
  const task = makeTask({ id: 'essay', name: 'Essay', estimate_minutes: 120 })

  it('opens with the task selected and the time prefilled from what is left', async () => {
    const user = userEvent.setup()
    const focus = mockFocus({ focusedSecondsFor: (id) => (id === 'essay' ? 30 * 60 : 0) })
    renderScreen(<FocusScreen />, {
      route: '/focus?task=essay',
      data: mockData({ tasks: [task] }),
      focus,
    })

    expect(screen.getByLabelText('Task')).toHaveValue('essay')
    expect(screen.getByText('1h 30m left of the 2h estimate.')).toBeInTheDocument()
    expect(screen.getByLabelText('Custom')).toHaveValue(90)

    await user.click(screen.getByRole('radio', { name: 'Pomodoro' }))
    expect(screen.getByLabelText('Rounds')).toHaveValue(4) // 90 / 25 = 3.6 → 4

    await user.click(screen.getByRole('radio', { name: 'Snowy peaks under stars' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(focus.start).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'pomodoro',
        taskId: 'essay',
        taskName: 'Essay',
        pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds: 4 },
      }),
      'peaks',
    )
  })

  it('falls back to 25 minutes when the task has no time left, and offers "No task"', async () => {
    const user = userEvent.setup()
    const focus = mockFocus({ focusedSecondsFor: () => 3 * 60 * 60 })
    renderScreen(<FocusScreen />, { route: '/focus?task=essay', data: mockData({ tasks: [task] }), focus })
    expect(screen.getByLabelText('Custom')).toHaveValue(25)

    await user.selectOptions(screen.getByLabelText('Task'), '')
    await user.click(screen.getByRole('button', { name: '45 min' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(focus.start).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'timer', timerMinutes: 45, taskId: null }),
      'mountains',
    )
  })

  it('shows totals and the timeline area', async () => {
    renderScreen(<FocusScreen />, { route: '/focus', data: mockData({ tasks: [task] }) })
    expect(screen.getByText('This week (Mon–Sun)')).toBeInTheDocument()
    expect(await screen.findByText('No focus sessions yet today.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled()
  })
})
