import { formatBytes } from './format'

/** 50 MB — the largest file the Supabase free plan accepts. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024

export const STORAGE_BUCKET = 'task-files'

/** A friendly error message if the file is too big, otherwise null. */
export function fileSizeError(file: { name: string; size: number }): string | null {
  if (file.size <= MAX_FILE_BYTES) return null
  return `“${file.name}” is ${formatBytes(file.size)}. Each file can be at most 50 MB.`
}

/** Storage-safe version of a file name (the original name is kept in the database). */
export function safeStorageName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  return (cleaned || 'file').slice(-120)
}

/** Files live in a folder named with the user's ID: <user>/<task>/<file-id>-<name> */
export function storagePathFor(userId: string, taskId: string, fileId: string, name: string): string {
  return `${userId}/${taskId}/${fileId}-${safeStorageName(name)}`
}
