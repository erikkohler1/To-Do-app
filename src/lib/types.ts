export type Category = 'personal' | 'work'

export const CATEGORIES: ReadonlyArray<{ id: Category; label: string }> = [
  { id: 'personal', label: 'Personal' },
  { id: 'work', label: 'Work/School' },
]

export function categoryLabel(category: Category): string {
  return category === 'personal' ? 'Personal' : 'Work/School'
}

export type Priority = 'low' | 'medium' | 'high'

export const PRIORITIES: ReadonlyArray<{ id: Priority; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
]

/** "due" = a deadline, "do" = the day you plan to do it. */
export type DateType = 'due' | 'do'

export interface Folder {
  id: string
  category: Category
  parent_id: string | null
  name: string
  created_at: string
}

export interface TaskLink {
  url: string
  label: string
}

export interface TaskFile {
  id: string
  task_id: string
  storage_path: string
  file_name: string
  size_bytes: number
  mime_type: string | null
  created_at: string
}

export interface Task {
  id: string
  category: Category
  folder_id: string | null
  name: string
  notes: string
  /** Local calendar date, "YYYY-MM-DD" */
  due_date: string | null
  /** Whether due_date is a deadline or a planned day. */
  date_type: DateType
  /** Repeats every this many days after being checked off (do dates only). */
  repeat_days: number | null
  /** Local time, "HH:MM" */
  due_time: string | null
  estimate_minutes: number | null
  /** The priority the user picked (not the effective one). */
  priority: Priority
  links: TaskLink[]
  completed_at: string | null
  created_at: string
  updated_at: string
  files: TaskFile[]
}

/** The fields the Add/Edit screen saves. */
export interface TaskInput {
  name: string
  category: Category
  folder_id: string | null
  notes: string
  due_date: string | null
  /** Whether due_date is a deadline or a planned day. */
  date_type: DateType
  /** Repeats every this many days after being checked off (do dates only). */
  repeat_days: number | null
  due_time: string | null
  estimate_minutes: number | null
  priority: Priority
  links: TaskLink[]
}
