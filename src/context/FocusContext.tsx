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
import { deleteFocusSessionRows, friendlyError, uploadFocusEntries } from '../lib/api'
import * as engine from '../lib/focus/engine'
import type { FocusEntry, FocusSession, FocusSummary, StartOptions, StepResult } from '../lib/focus/engine'
import { loadFocusPrefs, saveFocusPrefs, type FocusPrefs } from '../lib/focus/prefs'
import { FocusSaveQueue, localStore } from '../lib/focus/queue'
import type { SceneId } from '../lib/focus/scenes'
import { formatClock } from '../lib/format'
import { KEYS, readJSON, writeJSON } from '../lib/storage'
import { useData } from './DataContext'
import { useToast } from './ToastContext'

const APP_TITLE = 'Tasks'

interface StoredState {
  session: FocusSession | null
  summary: FocusSummary | null
  background: SceneId
}

export interface FocusContextValue {
  session: FocusSession | null
  summary: FocusSummary | null
  background: SceneId
  overlayOpen: boolean
  prefs: FocusPrefs
  setPrefs: (prefs: FocusPrefs) => void
  /** Entries waiting to be saved on the server. */
  pending: FocusEntry[]
  /** Increases whenever saved focus history changes (so lists can reload). */
  historyVersion: number
  start: (options: StartOptions, background: SceneId) => void
  pause: () => void
  resume: () => void
  skipBreak: () => void
  extend: () => void
  end: () => void
  openOverlay: () => void
  closeOverlay: () => void
  dismissSummary: () => void
  /** Total focused seconds for a task: saved on the server + still waiting. */
  focusedSecondsFor: (taskId: string) => number
  deleteSession: (sessionId: string) => Promise<void>
}

export const FocusContext = createContext<FocusContextValue | null>(null)

function loadStored(userId: string): StoredState {
  const raw = readJSON<Partial<StoredState> | null>(KEYS.focusSession(userId), null)
  const prefs = loadFocusPrefs()
  return {
    session: raw && engine.isFocusSession(raw.session) ? raw.session : null,
    summary: raw?.summary && typeof raw.summary === 'object' ? raw.summary : null,
    background: (raw?.background as SceneId) ?? prefs.background,
  }
}

/**
 * Runs the one focus session (it keeps going while you use the rest of the
 * app), saves it on the device after every change so a refresh picks it up,
 * and saves focus history to the server with retries.
 */
export function FocusProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { focusTotals, refreshFocusTotals } = useData()
  const { showToast } = useToast()

  const queue = useMemo(
    () => new FocusSaveQueue(localStore(KEYS.focusQueue(userId)), uploadFocusEntries),
    [userId],
  )

  const [state, setState] = useState<StoredState>(() => loadStored(userId))
  const [overlayOpen, setOverlayOpen] = useState(() => Boolean(state.session || state.summary))
  const [prefs, setPrefsState] = useState<FocusPrefs>(loadFocusPrefs)
  const [pending, setPending] = useState<FocusEntry[]>(() => queue.pending())
  const [historyVersion, setHistoryVersion] = useState(0)
  const stateRef = useRef(state)

  // Save the session on the device after every change.
  useEffect(() => {
    stateRef.current = state
    writeJSON(KEYS.focusSession(userId), state)
  }, [state, userId])

  const flush = useCallback(async () => {
    if (!queue.pending().length) return
    const result = await queue.flush()
    if (result.saved > 0) {
      // Fetch the new totals first, then drop the saved entries from "pending",
      // so nothing is counted twice or briefly missing.
      await refreshFocusTotals()
      setHistoryVersion((v) => v + 1)
    }
    setPending(queue.pending())
  }, [queue, refreshFocusTotals])

  const record = useCallback(
    (entries: FocusEntry[]) => {
      if (!entries.length) return
      queue.enqueue(entries)
      setPending(queue.pending())
      void flush()
    },
    [queue, flush],
  )

  /** Applies an engine step: stores the session, queues new entries, shows the summary. */
  const applyStep = useCallback(
    (step: StepResult) => {
      record(step.newEntries)
      setState((prev) => ({
        ...prev,
        session: step.session,
        summary: step.summary ?? prev.summary,
      }))
      if (step.summary) setOverlayOpen(true)
    },
    [record],
  )

  // Keep the timer moving: catch up every second and whenever the app returns.
  useEffect(() => {
    const tick = () => {
      const current = stateRef.current.session
      if (!current) {
        if (document.title !== APP_TITLE) document.title = APP_TITLE
        return
      }
      const now = Date.now()
      const step = engine.advance(current, now)
      if (step.session !== current || step.summary) {
        stateRef.current = { ...stateRef.current, session: step.session }
        applyStep(step)
      }
      const s = step.session
      if (s) {
        const label = s.phase === 'focus' ? 'Focus' : 'Break'
        const clock = formatClock(engine.remainingMs(s, now))
        document.title = engine.isPaused(s) ? `Paused · ${clock}` : `${clock} · ${label}`
      } else {
        document.title = APP_TITLE
      }
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      document.title = APP_TITLE
    }
  }, [applyStep])

  // Retry unsaved focus history: on start, every 30 s, and when back online.
  useEffect(() => {
    const first = window.setTimeout(() => void flush(), 1000)
    const timer = window.setInterval(() => void flush(), 30_000)
    const onOnline = () => void flush()
    window.addEventListener('online', onOnline)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener('online', onOnline)
    }
  }, [flush])

  const setPrefs = useCallback((next: FocusPrefs) => {
    setPrefsState(next)
    saveFocusPrefs(next)
  }, [])

  const withSession = useCallback(
    (fn: (s: FocusSession, now: number) => StepResult) => {
      const current = stateRef.current.session
      if (!current) return
      const step = fn(current, Date.now())
      stateRef.current = { ...stateRef.current, session: step.session }
      applyStep(step)
    },
    [applyStep],
  )

  const start = useCallback((options: StartOptions, background: SceneId) => {
    if (stateRef.current.session) {
      // Only one session at a time.
      setOverlayOpen(true)
      return
    }
    const session = engine.startSession(options, Date.now())
    const next = { session, summary: null, background }
    stateRef.current = next
    setState(next)
    setOverlayOpen(true)
  }, [])

  const pause = useCallback(() => withSession((s, now) => engine.pause(s, now)), [withSession])
  const resume = useCallback(
    () =>
      withSession((s, now) => ({ session: engine.resume(s, now), newEntries: [], summary: null })),
    [withSession],
  )
  const skipBreak = useCallback(() => withSession((s, now) => engine.skipBreak(s, now)), [withSession])
  const extend = useCallback(() => withSession((s, now) => engine.extend(s, now)), [withSession])
  const end = useCallback(() => withSession((s, now) => engine.endSession(s, now)), [withSession])

  const dismissSummary = useCallback(() => {
    setState((prev) => ({ ...prev, summary: null }))
    setOverlayOpen(false)
  }, [])

  const focusedSecondsFor = useCallback(
    (taskId: string) =>
      (focusTotals[taskId] ?? 0) +
      pending.filter((e) => e.task_id === taskId).reduce((sum, e) => sum + e.seconds, 0),
    [focusTotals, pending],
  )

  const deleteSession = useCallback(
    async (sessionId: string) => {
      queue.remove((e) => e.session_id === sessionId)
      setPending(queue.pending())
      try {
        await deleteFocusSessionRows(sessionId)
      } catch (e) {
        showToast(friendlyError(e), 'error')
        throw e
      }
      await refreshFocusTotals()
      setHistoryVersion((v) => v + 1)
    },
    [queue, refreshFocusTotals, showToast],
  )

  const value = useMemo<FocusContextValue>(
    () => ({
      session: state.session,
      summary: state.summary,
      background: state.background,
      overlayOpen,
      prefs,
      setPrefs,
      pending,
      historyVersion,
      start,
      pause,
      resume,
      skipBreak,
      extend,
      end,
      openOverlay: () => setOverlayOpen(true),
      closeOverlay: () => setOverlayOpen(false),
      dismissSummary,
      focusedSecondsFor,
      deleteSession,
    }),
    [
      state,
      overlayOpen,
      prefs,
      setPrefs,
      pending,
      historyVersion,
      start,
      pause,
      resume,
      skipBreak,
      extend,
      end,
      dismissSummary,
      focusedSecondsFor,
      deleteSession,
    ],
  )

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>
}

export function useFocus(): FocusContextValue {
  const value = useContext(FocusContext)
  if (!value) throw new Error('useFocus must be used inside <FocusProvider>')
  return value
}
