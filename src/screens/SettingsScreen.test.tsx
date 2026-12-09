import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeFolder, makeTask } from '../test/fixtures'
import { mockData, renderScreen } from '../test/render'
import { SettingsScreen } from './SettingsScreen'

describe('<SettingsScreen>', () => {
  const folders = [
    makeFolder({ id: 'science', name: 'Science' }),
    makeFolder({ id: 'bio', name: 'Biology', parent_id: 'science' }),
    makeFolder({ id: 'empty', name: 'Empty' }),
  ]

  it('shows nested folders under each fixed category, plus account email', () => {
    renderScreen(<SettingsScreen />, { data: mockData({ folders }) })
    expect(screen.getByRole('heading', { name: 'Personal' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Work/School' })).toBeInTheDocument()
    expect(screen.getByText('Biology')).toBeInTheDocument()
    expect(screen.getByText('me@example.com')).toBeInTheDocument()
  })

  it('asks before deleting a folder with contents, and says where they go', async () => {
    const user = userEvent.setup()
    const tasks = [makeTask({ folder_id: 'bio' }), makeTask({ folder_id: 'bio' })]
    const { data } = renderScreen(<SettingsScreen />, { data: mockData({ folders, tasks }) })

    await user.click(screen.getByRole('button', { name: 'Options for folder Biology' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete “Biology”?' })
    expect(dialog).toHaveTextContent('It contains 2 tasks. They will be moved up into “Science”.')
    expect(data.deleteFolder).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete folder' }))
    expect(data.deleteFolder).toHaveBeenCalledWith('bio')
  })

  it('deletes an empty folder straight away', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<SettingsScreen />, { data: mockData({ folders }) })
    await user.click(screen.getByRole('button', { name: 'Options for folder Empty' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(data.deleteFolder).toHaveBeenCalledWith('empty')
  })

  it('creates a folder inside a folder', async () => {
    const user = userEvent.setup()
    const { data } = renderScreen(<SettingsScreen />, { data: mockData({ folders }) })
    await user.click(screen.getByRole('button', { name: 'Options for folder Biology' }))
    await user.click(screen.getByRole('button', { name: 'New folder inside' }))
    await user.type(screen.getByLabelText('Folder name'), 'Cells')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(data.createFolder).toHaveBeenCalledWith('personal', 'bio', 'Cells')
  })

  it('cannot move a folder into its own subfolder', async () => {
    const user = userEvent.setup()
    renderScreen(<SettingsScreen />, { data: mockData({ folders }) })
    await user.click(screen.getByRole('button', { name: 'Options for folder Science' }))
    await user.click(screen.getByRole('button', { name: 'Move' }))
    expect(screen.getByRole('radio', { name: 'Biology' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Empty' })).toBeEnabled()
  })
})
