import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import * as api from '../lib/api'
import { applyFolderDelete, applyFolderMove, type MoveTarget } from '../lib/folders'
import { localStore } from '../lib/focus/queue'
import { formatDue } from '../lib/format'
import { isRepeating, nextRepeatDate } from '../lib/repeat'
import { KEYS } from '../lib/storage'
import type { Category, Folder, Task, TaskFile, TaskInput } from '../lib/types'
import { uuid } from '../lib/uuid'
import { useToast } from './ToastContext'

export interface FileChanges {
  add: File[]
  remove: TaskFile[]
}

export interface DataContextValue {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  folders: Folder[]
  tasks: Task[]
  /** Focused seconds per task saved on the server. */
  focusTotals: Record<string, number>
  refresh: () => Promise<void>
  refreshFocusTotals: () => Promise<void>
  createTask: (input: TaskInput, files: File[]) => Promise<Task>
  updateTask: (id: string, input: TaskInput, files: FileChanges) => Promise<Task>
  /**
   * Checks a task off (or back on). A repeating task is not completed: it moves
   * to its next do date, which is returned (and already shown to the user).
   */
  setTaskCompleted: (id: string, completed: boolean) => Promise<{ nextDate: string | null }>
  deleteTask: (id: string) => Promise<void>
  createFolder: (category: Category, parentId: string | null, name: string) => Promise<Folder>
  renameFolder: (id: string, name: string) => Promise<void>
  moveFolder: (id: string, target: MoveTarget) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  getSignedUrls: (files: TaskFile[]) => Promise<Record<string, string>>
}

/** A second tap this soon after checking off a repeating task is ignored. */
const DOUBLE_TAP_MS = 1500

export const DataContext = createContext<DataContextValue | null>(null)

/** Loads the signed-in user's folders and tasks and keeps them in sync. */
export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { showToast } = useToast()
  const [status, setStatus] = useState<DataContextValue['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [focusTotals, setFocusTotals] = useState<Record<string, number>>({})
  const lastLoad = useRef(0)
  const tasksRef = useRef(tasks)
  useEffect(() => {
    tasksRef.current = tasks
  }, [tasks])

  const refresh = useCallback(async () => {
    try {
      const [nextFolders, nextTasks, totals] = await Promise.all([
        api.loadFolders(),
        api.loadTasks(),
        api.loadFocusTotals(),
      ])
      setFolders(nextFolders)
      setTasks(nextTasks)
      setFocusTotals(totals)
      setError(null)
      setStatus('ready')
      lastLoad.current = Date.now()
    } catch (e) {
      setError(api.friendlyError(e))
      setStatus((s) => (s === 'ready' ? 'ready' : 'error'))
    }
  }, [])

  const refreshFocusTotals = useCallback(async () => {
    try {
      setFocusTotals(await api.loadFocusTotals())
    } catch {
      // Not critical: totals are refreshed again later.
    }
  }, [])

  useEffect(() => {
    // Initial load when the signed-in user is known.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
  }, [refresh, userId])

  // Pick up changes made on another device when the app comes back to the front.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > 60_000) {
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const replaceTask = useCallback((task: Task) => {
    setTasks((list) => {
      const exists = list.some((t) => t.id === task.id)
      return exists ? list.map((t) => (t.id === task.id ? task : t)) : [...list, task]
    })
  }, [])

  const createTask = useCallback(
    async (input: TaskInput, files: File[]) => {
      const id = uuid()
      let task = await api.insertTask(id, input)
      replaceTask(task)
      if (files.length) {
        try {
          const saved = await api.uploadTaskFiles(userId, id, files)
          task = { ...task, files: [...task.files, ...saved] }
          replaceTask(task)
        } catch (e) {
          showToast(`The task was saved, but a file could not be uploaded: ${api.friendlyError(e)}`, 'error')
        }
      }
      return task
    },
    [userId, replaceTask, showToast],
  )

  const updateTask = useCallback(
    async (id: string, input: TaskInput, changes: FileChanges) => {
      let task = await api.updateTaskRow(id, input)
      const removedIds = new Set(changes.remove.map((f) => f.id))
      if (changes.remove.length) {
        await api.deleteTaskFiles(changes.remove)
      }
      task = { ...task, files: task.files.filter((f) => !removedIds.has(f.id)) }
      replaceTask(task)
      if (changes.add.length) {
        try {
          const saved = await api.uploadTaskFiles(userId, id, changes.add)
          task = { ...task, files: [...task.files, ...saved] }
          replaceTask(task)
        } catch (e) {
          showToast(`Changes saved, but a file could not be uploaded: ${api.friendlyError(e)}`, 'error')
        }
      }
      return task
    },
    [userId, replaceTask, showToast],
  )

  const moveRepeatingTask = useCallback(
    async (id: string, from: string, to: string) => {
      const setDate = (date: string) =>
        setTasks((list) => list.map((t) => (t.id === id ? { ...t, due_date: date } : t)))
      setDate(to)
      try {
        await api.setDueDate(id, to)
      } catch (e) {
        setDate(from)
        showToast(api.friendlyError(e), 'error')
        throw e
      }
    },
    [showToast],
  )

  // A repeating task's checkbox is empty again right after checking it off, so
  // a double tap would otherwise skip a whole repeat.
  const justRepeated = useRef(new Map<string, Promise<{ nextDate: string | null }>>())

  const checkOffRepeating = useCallback(
    (id: string, doDate: string, repeatDays: number) => {
      const recent = justRepeated.current.get(id)
      if (recent) return recent
      const now = new Date()
      const nextDate = nextRepeatDate(doDate, repeatDays, now)
      const forget = () => justRepeated.current.delete(id)
      const result = moveRepeatingTask(id, doDate, nextDate).then(
        () => {
          window.setTimeout(forget, DOUBLE_TAP_MS)
          showToast(`Done. Next: ${formatDue(nextDate, null, now)}`, 'info', {
            label: 'Undo',
            onClick: () => {
              forget()
              void moveRepeatingTask(id, nextDate, doDate).catch(() => {})
            },
          })
          return { nextDate }
        },
        (e: unknown) => {
          forget()
          throw e
        },
      )
      justRepeated.current.set(id, result)
      return result
    },
    [moveRepeatingTask, showToast],
  )

  const setTaskCompleted = useCallback(
    async (id: string, completed: boolean) => {
      const before = tasksRef.current.find((t) => t.id === id)
      if (!before) return { nextDate: null }
      if (completed && !before.completed_at && isRepeating(before)) {
        return checkOffRepeating(id, before.due_date, before.repeat_days)
      }
      const completedAt = completed ? new Date().toISOString() : null
      // Update the screen right away, then save; undo if the save fails.
      setTasks((list) => list.map((t) => (t.id === id ? { ...t, completed_at: completedAt } : t)))
      try {
        await api.setCompleted(id, completedAt)
      } catch (e) {
        setTasks((list) => list.map((t) => (t.id === id ? { ...t, completed_at: before.completed_at } : t)))
        showToast(api.friendlyError(e), 'error')
        throw e
      }
      return { nextDate: null }
    },
    [checkOffRepeating, showToast],
  )

  const deleteTask = useCallback(
    async (id: string) => {
      const task = tasksRef.current.find((t) => t.id === id)
      if (!task) return
      await api.deleteTaskAndFiles(userId, task)
      setTasks((list) => list.filter((t) => t.id !== id))
      // Focus history is kept; entries still waiting to be saved lose the link
      // to the deleted task (they keep its name).
      const queue = localStore(KEYS.focusQueue(userId))
      queue.save(queue.load().map((e) => (e.task_id === id ? { ...e, task_id: null } : e)))
    },
    [userId],
  )

  const createFolder = useCallback(async (category: Category, parentId: string | null, name: string) => {
    const folder = await api.insertFolder(category, parentId, name)
    setFolders((list) => [...list, folder])
    return folder
  }, [])

  const renameFolder = useCallback(async (id: string, name: string) => {
    await api.renameFolderRow(id, name)
    setFolders((list) => list.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)))
  }, [])

  const foldersRef = useRef(folders)
  useEffect(() => {
    foldersRef.current = folders
  }, [folders])

  const moveFolder = useCallback(async (id: string, target: MoveTarget) => {
    // applyFolderMove throws for an impossible move, so it never reaches the server.
    const before = foldersRef.current
    const next = applyFolderMove(before, [], id, target)
    await api.moveFolderRow(id, target)
    setFolders(next.folders)
    setTasks((list) => applyFolderMove(before, list, id, target).tasks)
  }, [])

  const deleteFolder = useCallback(async (id: string) => {
    await api.deleteFolderMoveUp(id)
    const current = foldersRef.current
    setFolders(applyFolderDelete(current, [], id).folders)
    setTasks((list) => applyFolderDelete(current, list, id).tasks)
  }, [])

  const value = useMemo<DataContextValue>(
    () => ({
      status,
      error,
      folders,
      tasks,
      focusTotals,
      refresh,
      refreshFocusTotals,
      createTask,
      updateTask,
      setTaskCompleted,
      deleteTask,
      createFolder,
      renameFolder,
      moveFolder,
      deleteFolder,
      getSignedUrls: api.createSignedUrls,
    }),
    [
      status,
      error,
      folders,
      tasks,
      focusTotals,
      refresh,
      refreshFocusTotals,
      createTask,
      updateTask,
      setTaskCompleted,
      deleteTask,
      createFolder,
      renameFolder,
      moveFolder,
      deleteFolder,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData must be used inside <DataProvider>')
  return value
}
