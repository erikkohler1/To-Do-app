/**
 * Saves focus entries to the server, keeping them on the device until the
 * save succeeds. Each entry has an ID made on the device and the server
 * ignores IDs it already has, so retrying a save (even one that actually
 * reached the server before the connection dropped) never makes duplicates.
 */
import { readJSON, writeJSON } from '../storage'
import type { FocusEntry } from './engine'

export interface QueueStore {
  load(): FocusEntry[]
  save(entries: FocusEntry[]): void
}

/** Sends a batch to the server. Must throw if the batch was not saved. */
export type UploadFn = (entries: FocusEntry[]) => Promise<void>

export interface FlushResult {
  saved: number
  remaining: number
  error: unknown
}

export function memoryStore(initial: FocusEntry[] = []): QueueStore {
  let items = [...initial]
  return {
    load: () => [...items],
    save: (entries) => {
      items = [...entries]
    },
  }
}

export function localStore(key: string): QueueStore {
  return {
    load: () => {
      const value = readJSON<unknown>(key, [])
      return Array.isArray(value) ? (value as FocusEntry[]) : []
    },
    save: (entries) => writeJSON(key, entries),
  }
}

export class FocusSaveQueue {
  private inFlight: Promise<FlushResult> | null = null
  private readonly store: QueueStore
  private readonly upload: UploadFn

  constructor(store: QueueStore, upload: UploadFn) {
    this.store = store
    this.upload = upload
  }

  pending(): FocusEntry[] {
    return this.store.load()
  }

  /** Adds entries, skipping any whose ID is already waiting. */
  enqueue(entries: FocusEntry[]): void {
    if (!entries.length) return
    const current = this.store.load()
    const ids = new Set(current.map((e) => e.id))
    this.store.save([...current, ...entries.filter((e) => !ids.has(e.id))])
  }

  /** Removes waiting entries that match (e.g. a deleted session). */
  remove(match: (entry: FocusEntry) => boolean): void {
    this.store.save(this.store.load().filter((e) => !match(e)))
  }

  /** Changes waiting entries (e.g. clear task_id when the task is deleted). */
  update(change: (entry: FocusEntry) => FocusEntry): void {
    this.store.save(this.store.load().map(change))
  }

  /**
   * Tries to save everything waiting. Only one save runs at a time; calling
   * flush() during a save returns that same save.
   */
  flush(): Promise<FlushResult> {
    if (!this.inFlight) {
      this.inFlight = this.flushAll().finally(() => {
        this.inFlight = null
      })
    }
    return this.inFlight
  }

  private async flushAll(): Promise<FlushResult> {
    let saved = 0
    // Entries added while a batch was being sent go out in the next pass.
    for (let pass = 0; pass < 5; pass++) {
      const batch = this.store.load()
      if (!batch.length) break
      try {
        await this.upload(batch)
      } catch (error) {
        return { saved, remaining: this.store.load().length, error }
      }
      const sent = new Set(batch.map((e) => e.id))
      this.store.save(this.store.load().filter((e) => !sent.has(e.id)))
      saved += batch.length
    }
    return { saved, remaining: this.store.load().length, error: null }
  }
}
