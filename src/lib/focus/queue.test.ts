import { describe, expect, it, vi } from 'vitest'
import type { FocusEntry } from './engine'
import { FocusSaveQueue, localStore, memoryStore } from './queue'

const entry = (id: string): FocusEntry => ({
  id,
  session_id: 'session-1',
  task_id: 'task-1',
  task_name: 'Essay',
  mode: 'timer',
  round: null,
  started_at: '2026-12-08T09:00:00.000Z',
  ended_at: '2026-12-08T09:25:00.000Z',
  seconds: 1500,
  ended_early: false,
})

/** A pretend server that, like the real one, ignores IDs it already has. */
function fakeServer() {
  const rows = new Map<string, FocusEntry>()
  let failNext = 0
  let dropResponseNext = 0
  const upload = vi.fn(async (batch: FocusEntry[]) => {
    if (failNext > 0) {
      failNext--
      throw new Error('Failed to fetch')
    }
    for (const e of batch) if (!rows.has(e.id)) rows.set(e.id, e)
    if (dropResponseNext > 0) {
      // Saved on the server, but the phone never heard back.
      dropResponseNext--
      throw new Error('Network connection was lost')
    }
  })
  return {
    rows,
    upload,
    failTimes: (n: number) => {
      failNext = n
    },
    dropResponses: (n: number) => {
      dropResponseNext = n
    },
  }
}

describe('saving focus history with retries', () => {
  it('keeps entries on the device when a save fails, and retries them later', async () => {
    const server = fakeServer()
    const queue = new FocusSaveQueue(memoryStore(), server.upload)
    queue.enqueue([entry('a'), entry('b')])

    server.failTimes(1)
    const first = await queue.flush()
    expect(first.error).toBeTruthy()
    expect(queue.pending().map((e) => e.id)).toEqual(['a', 'b'])
    expect(server.rows.size).toBe(0)

    const second = await queue.flush()
    expect(second).toMatchObject({ saved: 2, remaining: 0, error: null })
    expect(queue.pending()).toEqual([])
    expect([...server.rows.keys()]).toEqual(['a', 'b'])
  })

  it('never creates duplicates, even when a save reached the server but the reply was lost', async () => {
    const server = fakeServer()
    const queue = new FocusSaveQueue(memoryStore(), server.upload)
    queue.enqueue([entry('a')])

    server.dropResponses(1)
    await queue.flush()
    expect(queue.pending()).toHaveLength(1) // the app doesn't know it worked
    expect(server.rows.size).toBe(1)

    await queue.flush()
    await queue.flush()
    expect(queue.pending()).toHaveLength(0)
    expect(server.rows.size).toBe(1)
    // The retry sent the same ID, not a new one.
    expect(server.upload.mock.calls.map((call) => call[0].map((e) => e.id))).toEqual([['a'], ['a']])
  })

  it('does not queue the same entry twice', () => {
    const queue = new FocusSaveQueue(memoryStore(), async () => {})
    queue.enqueue([entry('a')])
    queue.enqueue([entry('a'), entry('b')])
    expect(queue.pending().map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('runs only one save at a time', async () => {
    let release: () => void = () => {}
    const upload = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const queue = new FocusSaveQueue(memoryStore(), upload)
    queue.enqueue([entry('a')])
    const one = queue.flush()
    const two = queue.flush()
    expect(one).toBe(two)
    release()
    await one
    expect(upload).toHaveBeenCalledTimes(1)
  })

  it('entries added during a save are kept and sent next', async () => {
    let queue: FocusSaveQueue | null = null
    const sent: string[][] = []
    const upload = vi.fn(async (batch: FocusEntry[]) => {
      sent.push(batch.map((e) => e.id))
      if (sent.length === 1) queue!.enqueue([entry('late')])
    })
    queue = new FocusSaveQueue(memoryStore(), upload)
    queue.enqueue([entry('a')])
    const result = await queue.flush()
    expect(sent).toEqual([['a'], ['late']])
    expect(result).toMatchObject({ saved: 2, remaining: 0 })
  })

  it('survives closing the app: waiting entries are stored on the device', async () => {
    const server = fakeServer()
    server.failTimes(1)
    const before = new FocusSaveQueue(localStore('test-queue'), server.upload)
    before.enqueue([entry('a')])
    await before.flush()

    // "Reopen the app": a new queue reading the same storage.
    const after = new FocusSaveQueue(localStore('test-queue'), server.upload)
    expect(after.pending().map((e) => e.id)).toEqual(['a'])
    await after.flush()
    expect(after.pending()).toEqual([])
    expect(server.rows.size).toBe(1)
  })

  it('can remove or change waiting entries', () => {
    const queue = new FocusSaveQueue(memoryStore(), async () => {})
    queue.enqueue([entry('a'), { ...entry('b'), session_id: 'other' }])
    queue.update((e) => (e.task_id === 'task-1' ? { ...e, task_id: null } : e))
    expect(queue.pending().every((e) => e.task_id === null)).toBe(true)
    queue.remove((e) => e.session_id === 'other')
    expect(queue.pending().map((e) => e.id)).toEqual(['a'])
  })
})
