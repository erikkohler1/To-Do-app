/**
 * Everything that talks to Supabase (database + file storage) lives here.
 * Row Level Security on the server makes sure each user only reaches their
 * own rows and files; user_id is filled in by the database itself.
 */
import { normalizeTime } from './dates'
import { STORAGE_BUCKET, storagePathFor } from './files'
import type { FocusEntry } from './focus/engine'
import type { TimeRange } from './focus/stats'
import type { MoveTarget } from './folders'
import { safeHref } from './links'
import { requireSupabase } from './supabase'
import type { Category, Folder, Task, TaskFile, TaskInput, TaskLink } from './types'
import { uuid } from './uuid'

interface DbError {
  message: string
  code?: string
}

/** Turns technical errors into something a person can act on. */
export function friendlyError(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as DbError).message)
      : String(error ?? 'Something went wrong')
  if (/failed to fetch|network|load failed|fetch failed/i.test(message)) {
    return 'Can’t reach the server. Check your internet connection and try again.'
  }
  if (/payload too large|maximum allowed size|exceeded the maximum/i.test(message)) {
    return 'That file is too big. Each file can be at most 50 MB.'
  }
  if (/JWT|not authenticated|invalid claim/i.test(message)) {
    return 'Your sign-in has expired. Please sign out and sign in again.'
  }
  return message
}

const PAGE_SIZE = 1000

/** Supabase returns at most 1000 rows per request, so read page by page. */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: DbError | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) break
  }
  return rows
}

// ---------------------------------------------------------------------------
// Mapping database rows to app objects
// ---------------------------------------------------------------------------

type TaskRow = Omit<Task, 'files' | 'links'> & { links: unknown; task_files?: TaskFile[] | null }

function toLinks(value: unknown): TaskLink[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((l): l is { url: unknown; label?: unknown } => !!l && typeof l === 'object' && 'url' in l)
    .map((l) => ({ url: String(l.url), label: typeof l.label === 'string' ? l.label : '' }))
    .filter((l) => safeHref(l.url) !== '#')
}

export function rowToTask(row: TaskRow): Task {
  const { task_files, ...rest } = row
  return {
    ...rest,
    notes: rest.notes ?? '',
    due_time: normalizeTime(rest.due_time),
    links: toLinks(row.links),
    files: [...(task_files ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
  }
}

const TASK_COLUMNS =
  'id, category, folder_id, name, notes, due_date, date_type, repeat_days, due_time, estimate_minutes, priority, links, completed_at, created_at, updated_at, task_files(id, task_id, storage_path, file_name, size_bytes, mime_type, created_at)'

const FOLDER_COLUMNS = 'id, category, parent_id, name, created_at'

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export async function loadFolders(): Promise<Folder[]> {
  const sb = requireSupabase()
  return fetchAllRows<Folder>((from, to) =>
    sb.from('folders').select(FOLDER_COLUMNS).order('created_at').order('id').range(from, to),
  )
}

export async function loadTasks(): Promise<Task[]> {
  const sb = requireSupabase()
  const rows = await fetchAllRows<TaskRow>((from, to) =>
    sb.from('tasks').select(TASK_COLUMNS).order('created_at').order('id').range(from, to),
  )
  return rows.map(rowToTask)
}

/** Total focused seconds per task ID. */
export async function loadFocusTotals(): Promise<Record<string, number>> {
  const sb = requireSupabase()
  const rows = await fetchAllRows<{ task_id: string; seconds: number | string }>((from, to) =>
    sb.from('task_focus_totals').select('task_id, seconds').order('task_id').range(from, to),
  )
  return Object.fromEntries(rows.map((r) => [r.task_id, Number(r.seconds) || 0]))
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

function inputToRow(input: TaskInput) {
  return {
    name: input.name.trim(),
    category: input.category,
    folder_id: input.folder_id,
    notes: input.notes,
    due_date: input.due_date,
    date_type: input.date_type,
    repeat_days: input.repeat_days,
    due_time: input.due_date ? input.due_time : null,
    estimate_minutes: input.estimate_minutes,
    priority: input.priority,
    links: input.links,
  }
}

export async function insertTask(id: string, input: TaskInput): Promise<Task> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('tasks')
    .insert({ id, ...inputToRow(input) })
    .select(TASK_COLUMNS)
    .single()
  if (error) throw error
  return rowToTask(data as TaskRow)
}

export async function updateTaskRow(id: string, input: TaskInput): Promise<Task> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('tasks')
    .update(inputToRow(input))
    .eq('id', id)
    .select(TASK_COLUMNS)
    .single()
  if (error) throw error
  return rowToTask(data as TaskRow)
}

export async function setCompleted(id: string, completedAt: string | null): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('tasks').update({ completed_at: completedAt }).eq('id', id)
  if (error) throw error
}

/** Moves a repeating task to another do date. */
export async function setDueDate(id: string, dueDate: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('tasks').update({ due_date: dueDate }).eq('id', id)
  if (error) throw error
}

/** Deletes a task and every file stored for it. */
export async function deleteTaskAndFiles(userId: string, task: Task): Promise<void> {
  const sb = requireSupabase()
  const prefix = `${userId}/${task.id}`
  const { data: objects, error: listError } = await sb.storage
    .from(STORAGE_BUCKET)
    .list(prefix, { limit: 1000 })
  if (listError) throw listError
  const paths = new Set<string>(task.files.map((f) => f.storage_path))
  for (const object of objects ?? []) paths.add(`${prefix}/${object.name}`)
  if (paths.size) {
    const { error } = await sb.storage.from(STORAGE_BUCKET).remove([...paths])
    if (error) throw error
  }
  const { error } = await sb.from('tasks').delete().eq('id', task.id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export async function uploadTaskFiles(userId: string, taskId: string, files: File[]): Promise<TaskFile[]> {
  const sb = requireSupabase()
  const saved: TaskFile[] = []
  for (const file of files) {
    const id = uuid()
    const path = storagePathFor(userId, taskId, id, file.name)
    const { error: uploadError } = await sb.storage.from(STORAGE_BUCKET).upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    })
    if (uploadError) throw uploadError
    const { data, error } = await sb
      .from('task_files')
      .insert({
        id,
        task_id: taskId,
        storage_path: path,
        file_name: file.name.slice(0, 300) || 'file',
        size_bytes: file.size,
        mime_type: file.type || null,
      })
      .select('id, task_id, storage_path, file_name, size_bytes, mime_type, created_at')
      .single()
    if (error) {
      await sb.storage.from(STORAGE_BUCKET).remove([path])
      throw error
    }
    saved.push(data as TaskFile)
  }
  return saved
}

export async function deleteTaskFiles(files: TaskFile[]): Promise<void> {
  if (!files.length) return
  const sb = requireSupabase()
  const { error: storageError } = await sb.storage
    .from(STORAGE_BUCKET)
    .remove(files.map((f) => f.storage_path))
  if (storageError) throw storageError
  const { error } = await sb
    .from('task_files')
    .delete()
    .in(
      'id',
      files.map((f) => f.id),
    )
  if (error) throw error
}

/** Short-lived private links for opening files (valid for one hour). */
export async function createSignedUrls(files: TaskFile[]): Promise<Record<string, string>> {
  if (!files.length) return {}
  const sb = requireSupabase()
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrls(
    files.map((f) => f.storage_path),
    3600,
  )
  if (error) throw error
  const urls: Record<string, string> = {}
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) urls[item.path] = item.signedUrl
  }
  return urls
}

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export async function insertFolder(category: Category, parentId: string | null, name: string): Promise<Folder> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('folders')
    .insert({ category, parent_id: parentId, name: name.trim() })
    .select(FOLDER_COLUMNS)
    .single()
  if (error) throw error
  return data as Folder
}

export async function renameFolderRow(id: string, name: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('folders').update({ name: name.trim() }).eq('id', id)
  if (error) throw error
}

/** Moving to the other category carries subfolders and tasks along (done by the database). */
export async function moveFolderRow(id: string, target: MoveTarget): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('folders')
    .update({ parent_id: target.parentId, category: target.category })
    .eq('id', id)
  if (error) throw error
}

/** Deletes a folder; its subfolders and tasks move up to its parent. */
export async function deleteFolderMoveUp(id: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.rpc('delete_folder_move_up', { p_folder_id: id })
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Focus history
// ---------------------------------------------------------------------------

/** Errors that mean "this data can never be saved as is" (Postgres classes 22 and 23). */
const isDataError = (error: DbError) => /^2[23]/.test(error.code ?? '')

/**
 * Saves focus entries. IDs already on the server are ignored, so retries
 * never create duplicates. Throws (so the entries stay queued) on network
 * or sign-in problems.
 */
export async function uploadFocusEntries(entries: FocusEntry[]): Promise<void> {
  if (!entries.length) return
  const sb = requireSupabase()
  const upsert = (rows: FocusEntry[]) =>
    sb.from('focus_entries').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })

  const { error } = await upsert(entries)
  if (!error) return
  if (!isDataError(error)) throw error

  // One entry is a problem (e.g. its task was deleted while offline): go one by one.
  for (const entry of entries) {
    const { error: single } = await upsert([entry])
    if (!single) continue
    if (!isDataError(single)) throw single
    if (single.code === '23503' && entry.task_id) {
      // The task no longer exists — keep the history without the link (the name is kept).
      const { error: retry } = await upsert([{ ...entry, task_id: null }])
      if (!retry) continue
      if (!isDataError(retry)) throw retry
    }
    console.warn('A focus entry was rejected by the server and skipped:', entry, single)
  }
}

export async function loadFocusEntries(range: TimeRange): Promise<FocusEntry[]> {
  const sb = requireSupabase()
  return fetchAllRows<FocusEntry>((from, to) =>
    sb
      .from('focus_entries')
      .select('id, session_id, task_id, task_name, mode, round, started_at, ended_at, seconds, ended_early')
      .lt('started_at', new Date(range.end).toISOString())
      .gt('ended_at', new Date(range.start).toISOString())
      .order('started_at')
      .order('id')
      .range(from, to),
  )
}

export async function deleteFocusSessionRows(sessionId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.from('focus_entries').delete().eq('session_id', sessionId)
  if (error) throw error
}
