import type { Folder, Task } from '../lib/types'

let counter = 0

export function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1
  return {
    id: overrides.id ?? `task-${counter}`,
    category: 'personal',
    folder_id: null,
    name: `Task ${counter}`,
    notes: '',
    due_date: null,
    date_type: 'due',
    repeat_days: null,
    due_time: null,
    estimate_minutes: null,
    priority: 'medium',
    links: [],
    completed_at: null,
    created_at: `2026-01-01T00:00:${String(counter % 60).padStart(2, '0')}.000Z`,
    updated_at: '2026-01-01T00:00:00.000Z',
    files: [],
    ...overrides,
  }
}

export function makeFolder(overrides: Partial<Folder> & { id: string }): Folder {
  return {
    category: 'personal',
    parent_id: null,
    name: overrides.id,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

/** Tuesday, December 8, 2026, 10:00 local time. Week (Mon–Sun) is Dec 7–13. */
export const NOW = new Date(2026, 11, 8, 10, 0, 0)
