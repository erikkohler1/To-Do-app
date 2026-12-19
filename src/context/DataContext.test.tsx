import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../lib/api'
import { addDaysKey, toDateKey } from '../lib/dates'
import { makeTask } from '../test/fixtures'
import { DataProvider, useData } from './DataContext'
import { ToastProvider } from './ToastContext'

vi.mock('../lib/api')

const today = toDateKey(new Date())

function Probe() {
  const { tasks, setTaskCompleted } = useData()
  return tasks.map((t) => (
    <div key={t.id}>
      <p>{`${t.due_date} ${t.completed_at ? 'done' : 'open'}`}</p>
      <button onClick={() => void setTaskCompleted(t.id, true).catch(() => {})}>Check off</button>
    </div>
  ))
}

async function show(repeatDays: number | null) {
  vi.mocked(api.loadFolders).mockResolvedValue([])
  vi.mocked(api.loadFocusTotals).mockResolvedValue({})
  vi.mocked(api.loadTasks).mockResolvedValue([
    makeTask({ id: 't1', due_date: today, date_type: 'do', repeat_days: repeatDays }),
  ])
  render(
    <ToastProvider>
      <DataProvider userId="user-1">
        <Probe />
      </DataProvider>
    </ToastProvider>,
  )
  await screen.findByText(`${today} open`)
}

describe('checking off tasks', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(api.friendlyError).mockReturnValue('No connection')
  })

  it('a repeating task moves to its next date; a double tap counts once; Undo brings it back', async () => {
    const user = userEvent.setup()
    await show(14)
    await user.dblClick(screen.getByRole('button', { name: 'Check off' }))
    const next = addDaysKey(today, 14)
    expect(await screen.findByText(`${next} open`)).toBeInTheDocument()
    expect(api.setDueDate).toHaveBeenCalledTimes(1)
    expect(api.setDueDate).toHaveBeenCalledWith('t1', next)
    expect(api.setCompleted).not.toHaveBeenCalled()

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(`${today} open`)).toBeInTheDocument()
    expect(api.setDueDate).toHaveBeenLastCalledWith('t1', today)
  })

  it('goes back when saving fails', async () => {
    const user = userEvent.setup()
    await show(14)
    vi.mocked(api.setDueDate).mockRejectedValue(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Check off' }))
    expect(await screen.findByText('No connection')).toBeInTheDocument()
    expect(screen.getByText(`${today} open`)).toBeInTheDocument()
  })

  it('a normal task is completed as before', async () => {
    const user = userEvent.setup()
    await show(null)
    await user.click(screen.getByRole('button', { name: 'Check off' }))
    expect(await screen.findByText(`${today} done`)).toBeInTheDocument()
    expect(api.setDueDate).not.toHaveBeenCalled()
  })
})
