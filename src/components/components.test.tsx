import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from '../context/ThemeContext'
import { startSession } from '../lib/focus/engine'
import { LoginScreen } from '../screens/auth/AuthScreens'
import { makeTask } from '../test/fixtures'
import { mockAuth, mockData, mockFocus, renderScreen } from '../test/render'
import { BottomNav } from './BottomNav'
import { TimerOverlay } from './TimerOverlay'

describe('<BottomNav>', () => {
  it('has Today · Focus · (+) · Calendar · Settings', () => {
    render(
      <MemoryRouter initialEntries={['/today']}>
        <BottomNav />
      </MemoryRouter>,
    )
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('aria-label') ?? l.textContent)).toEqual([
      'Today',
      'Focus',
      'Add task',
      'Calendar',
      'Settings',
    ])
    expect(within(nav).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('<LoginScreen>', () => {
  it('checks the form and signs in', async () => {
    const user = userEvent.setup()
    const auth = mockAuth({ user: null })
    renderScreen(<LoginScreen />, { auth })
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address.')

    await user.type(screen.getByLabelText('Email'), 'me@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(auth.signIn).toHaveBeenCalledWith('me@example.com', 'secret-password')
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password')
  })

  it('shows sign-in errors in plain words', async () => {
    const user = userEvent.setup()
    const auth = mockAuth({
      user: null,
      signIn: async () => {
        throw new Error('That email and password don’t match. Please try again.')
      },
    })
    renderScreen(<LoginScreen />, { auth })
    await user.type(screen.getByLabelText('Email'), 'me@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('don’t match')
  })
})

describe('<TimerOverlay>', () => {
  const options = {
    mode: 'pomodoro' as const,
    timerMinutes: 25,
    pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds: 4 },
    taskId: 'essay',
    taskName: 'Essay',
  }

  it('shows phase, round, task and controls; ending asks first and says what is saved', async () => {
    const user = userEvent.setup()
    const session = startSession(options, Date.now() - 10 * 60_000 - 5_000)
    const focus = mockFocus({ session, overlayOpen: true })
    renderScreen(<TimerOverlay />, { focus })

    const dialog = screen.getByRole('dialog', { name: 'Focus timer' })
    expect(within(dialog).getByText('Focus')).toBeInTheDocument()
    expect(within(dialog).getByText('Round 1 of 4')).toBeInTheDocument()
    expect(within(dialog).getByText('Essay')).toBeInTheDocument()
    expect(within(dialog).getByRole('timer')).toHaveTextContent(/^14:5\d$/)

    await user.click(within(dialog).getByRole('button', { name: 'Pause' }))
    expect(focus.pause).toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: '+5 minutes' }))
    expect(focus.extend).toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'End session' }))
    const confirm = screen.getByRole('dialog', { name: 'End this session?' })
    expect(confirm).toHaveTextContent('10 minutes of focus will be saved.')
    await user.click(within(confirm).getByRole('button', { name: 'End session' }))
    expect(focus.end).toHaveBeenCalled()
  })

  it('after a session: summary, and never marks the task done by itself', async () => {
    const user = userEvent.setup()
    const task = makeTask({ id: 'essay', name: 'Essay', estimate_minutes: 60 })
    const focus = mockFocus({
      overlayOpen: true,
      focusedSecondsFor: () => 50 * 60,
      summary: {
        sessionId: 's',
        taskId: 'essay',
        taskName: 'Essay',
        mode: 'pomodoro',
        focusedSeconds: 50 * 60,
        completedRounds: 2,
        totalRounds: 2,
        endedEarly: false,
        endedAt: Date.now(),
      },
    })
    const { data } = renderScreen(<TimerOverlay />, { focus, data: mockData({ tasks: [task] }) })
    expect(screen.getByText('Session complete')).toBeInTheDocument()
    expect(screen.getByText('50m')).toBeInTheDocument()
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    expect(screen.getByText('1h estimated · 50m focused in total')).toBeInTheDocument()
    expect(screen.getByText('Mark this task as done?')).toBeInTheDocument()
    expect(data.setTaskCompleted).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Not now' }))
    expect(focus.dismissSummary).toHaveBeenCalled()
    expect(data.setTaskCompleted).not.toHaveBeenCalled()
  })
})

describe('theme', () => {
  function Probe() {
    const { theme, setTheme } = useTheme()
    return (
      <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme}
      </button>
    )
  }

  it('is dark by default and remembers light mode on the device', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(document.documentElement).toHaveClass('dark')
    await user.click(screen.getByRole('button', { name: 'dark' }))
    expect(document.documentElement).toHaveClass('light')
    expect(localStorage.getItem('tt.theme')).toBe('light')
  })
})
