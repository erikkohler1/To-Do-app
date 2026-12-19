import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useData } from '../context/DataContext'
import { useFocus } from '../context/FocusContext'
import { useToast } from '../context/ToastContext'
import { friendlyError } from '../lib/api'
import * as engine from '../lib/focus/engine'
import { formatClock, formatFocusSeconds, formatMinutes } from '../lib/format'
import { useTicker, useWakeLock } from '../lib/hooks'
import { ConfirmDialog } from './ConfirmDialog'
import { Icon } from './Icon'
import { Scene } from './scenes/Scene'

const PHASE_LABEL: Record<engine.Phase, string> = {
  focus: 'Focus',
  shortBreak: 'Short break',
  longBreak: 'Long break',
}

const HIDE_CONTROLS_AFTER_MS = 4000

const roundButton =
  'flex flex-col items-center gap-1.5 text-xs font-medium text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.6)] disabled:opacity-40'
const roundButtonCircle =
  'flex h-14 w-14 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md ring-1 ring-white/25 transition-colors hover:bg-black/55'

function RunningTimer() {
  const focus = useFocus()
  const session = focus.session!
  const paused = engine.isPaused(session)
  const now = useTicker(250, !paused)
  const [controlsVisible, setControlsVisible] = useState(true)
  /** Minutes that will be saved, while the "End session?" question is open. */
  const [confirmEnd, setConfirmEnd] = useState<number | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const mainButton = useRef<HTMLButtonElement>(null)

  useWakeLock(!paused)

  const showControls = useCallback(() => {
    setControlsVisible(true)
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_AFTER_MS)
  }, [])

  // Controls fade after a few seconds (but stay while paused or a dialog is open).
  useEffect(() => {
    if (paused || confirmEnd !== null) {
      window.clearTimeout(hideTimer.current)
      return
    }
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_AFTER_MS)
    return () => window.clearTimeout(hideTimer.current)
  }, [paused, confirmEnd])

  useEffect(() => {
    mainButton.current?.focus()
  }, [])

  const visible = controlsVisible || paused || confirmEnd !== null
  const remaining = engine.remainingMs(session, now)
  const isBreak = engine.isBreak(session.phase)

  return (
    <div
      className="fixed inset-0 z-50 select-none overflow-hidden bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Focus timer"
      onPointerDown={showControls}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') showControls()
      }}
      onKeyDown={showControls}
      onFocus={showControls}
    >
      <Scene scene={focus.background} />
      <div className="absolute inset-0 bg-black/10" />

      <div className="relative flex h-full flex-col pb-safe pl-safe pr-safe pt-safe">
        <div
          className={`flex items-center justify-between p-3 transition-opacity duration-500 ${
            visible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <button
            type="button"
            onClick={focus.closeOverlay}
            className="flex min-h-11 items-center gap-2 rounded-full bg-black/40 px-4 text-sm font-medium backdrop-blur-md ring-1 ring-white/25 hover:bg-black/55"
            aria-label="Hide timer (it keeps running)"
          >
            <Icon name="chevronDown" className="h-5 w-5" />
            Hide
          </button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-4">
          <div className="flex max-w-full flex-col items-center rounded-[2.5rem] bg-black/40 px-8 py-6 text-center ring-1 ring-white/15 backdrop-blur-md sm:px-14 sm:py-8">
            <div className="text-sm font-semibold uppercase tracking-[0.2em] text-white/90">
              {paused ? 'Paused' : PHASE_LABEL[session.phase]}
            </div>
            <div
              role="timer"
              aria-label={`${PHASE_LABEL[session.phase]}: ${Math.ceil(remaining / 60000)} minutes left`}
              className="tabular my-1 text-[clamp(4.5rem,22vw,10rem)] font-light leading-none tracking-tight [text-shadow:0_2px_12px_rgba(0,0,0,0.45)]"
            >
              {formatClock(remaining)}
            </div>
            <div className="text-sm text-white/90">
              {session.mode === 'pomodoro'
                ? `Round ${session.round} of ${session.totalRounds}`
                : 'Timer'}
            </div>
            <div className="mt-2 max-w-[80vw] truncate text-base font-medium text-white sm:max-w-md">
              {session.taskName ?? 'No task'}
            </div>
          </div>
        </div>

        <div
          className={`flex items-start justify-center gap-6 px-4 pb-8 pt-4 transition-opacity duration-500 sm:gap-10 ${
            visible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          aria-hidden={!visible}
        >
          {!isBreak && (
            <button type="button" className={roundButton} onClick={focus.extend} tabIndex={visible ? 0 : -1}>
              <span className={roundButtonCircle}>
                <span className="text-base font-semibold" aria-hidden="true">
                  +5
                </span>
              </span>
              +5 minutes
            </button>
          )}
          {isBreak && (
            <button type="button" className={roundButton} onClick={focus.skipBreak} tabIndex={visible ? 0 : -1}>
              <span className={roundButtonCircle}>
                <Icon name="skip" className="h-6 w-6" />
              </span>
              Skip break
            </button>
          )}
          <button
            ref={mainButton}
            type="button"
            className={roundButton}
            onClick={paused ? focus.resume : focus.pause}
            tabIndex={visible ? 0 : -1}
          >
            <span className={`${roundButtonCircle} h-[72px] w-[72px] bg-white/90 text-black ring-0 hover:bg-white`}>
              <Icon name={paused ? 'play' : 'pause'} className="h-8 w-8" />
            </span>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" className={roundButton} onClick={() => setConfirmEnd(Math.floor(engine.secondsIfEndedNow(session, Date.now()) / 60))} tabIndex={visible ? 0 : -1}>
            <span className={roundButtonCircle}>
              <Icon name="stop" className="h-6 w-6" />
            </span>
            End session
          </button>
        </div>
        {!visible && <p className="sr-only">Tap the screen to show the timer controls.</p>}
      </div>

      {confirmEnd !== null && (
        <ConfirmDialog
          title="End this session?"
          confirmLabel="End session"
          cancelLabel="Keep going"
          onCancel={() => setConfirmEnd(null)}
          onConfirm={() => {
            setConfirmEnd(null)
            focus.end()
          }}
        >
          {confirmEnd > 0
            ? `${confirmEnd} ${confirmEnd === 1 ? 'minute' : 'minutes'} of focus will be saved.`
            : 'Less than a minute of focus so far, so nothing will be saved.'}
        </ConfirmDialog>
      )}
    </div>
  )
}

function SessionSummary() {
  const focus = useFocus()
  const summary = focus.summary!
  const { tasks, setTaskCompleted } = useData()
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const firstButton = useRef<HTMLButtonElement>(null)
  const task = summary.taskId ? tasks.find((t) => t.id === summary.taskId) : undefined
  const actual = task ? focus.focusedSecondsFor(task.id) : 0

  useEffect(() => {
    firstButton.current?.focus()
  }, [])

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black text-white" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <Scene scene={focus.background} still />
      <div className="absolute inset-0 bg-black/45" />
      <div className="relative flex min-h-full items-center justify-center pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="w-full max-w-sm rounded-3xl bg-black/50 p-6 text-center ring-1 ring-white/15 backdrop-blur-xl">
          <h2 id="summary-title" className="text-xl font-medium">
            {summary.endedEarly ? 'Session ended' : 'Session complete'}
          </h2>
          <p className="mt-1 text-sm text-white/80">Nice, steady work.</p>

          <dl className="mt-6 grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl bg-white/10 p-3">
              <dt className="text-xs text-white/75">Time focused</dt>
              <dd className="tabular text-2xl font-light">{formatFocusSeconds(summary.focusedSeconds)}</dd>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <dt className="text-xs text-white/75">Rounds completed</dt>
              <dd className="tabular text-2xl font-light">
                {summary.mode === 'pomodoro' ? `${summary.completedRounds} of ${summary.totalRounds}` : summary.completedRounds ? '1 of 1' : '0 of 1'}
              </dd>
            </div>
            {summary.taskName && (
              <div className="col-span-2 rounded-2xl bg-white/10 p-3">
                <dt className="truncate text-xs text-white/75">{summary.taskName}</dt>
                <dd className="tabular mt-0.5 text-base">
                  {task?.estimate_minutes ? `${formatMinutes(task.estimate_minutes)} estimated` : 'No estimate'} ·{' '}
                  {formatFocusSeconds(actual)} focused in total
                </dd>
              </div>
            )}
          </dl>

          {task && !task.completed_at ? (
            <>
              <p className="mt-6 text-base">Mark this task as done?</p>
              <div className="mt-3 flex justify-center gap-3">
                <button
                  ref={firstButton}
                  type="button"
                  className="min-h-11 rounded-full px-5 text-sm font-medium ring-1 ring-white/40 hover:bg-white/10"
                  onClick={focus.dismissSummary}
                  disabled={busy}
                >
                  Not now
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-full bg-white px-5 text-sm font-medium text-black hover:bg-white/90"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      const { nextDate } = await setTaskCompleted(task.id, true)
                      if (!nextDate) showToast('Marked as done')
                      focus.dismissSummary()
                    } catch (e) {
                      showToast(friendlyError(e), 'error')
                      setBusy(false)
                    }
                  }}
                >
                  Mark as done
                </button>
              </div>
            </>
          ) : (
            <button
              ref={firstButton}
              type="button"
              className="mt-6 min-h-11 rounded-full bg-white px-6 text-sm font-medium text-black hover:bg-white/90"
              onClick={focus.dismissSummary}
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** The full-screen timer (or the summary when a session finishes). */
export function TimerOverlay() {
  const focus = useFocus()
  if (!focus.overlayOpen) return null
  if (focus.summary) return createPortal(<SessionSummary />, document.body)
  if (focus.session) return createPortal(<RunningTimer />, document.body)
  return null
}

/** Floating "Return to timer" button while a session runs in the background. */
export function ReturnToTimer({ aboveNav }: { aboveNav: boolean }) {
  const focus = useFocus()
  const session = focus.session
  const now = useTicker(1000, Boolean(session) && !focus.overlayOpen)
  if (!session || focus.overlayOpen) return null
  const paused = engine.isPaused(session)
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + ${aboveNav ? 84 : 16}px)` }}
    >
      <button
        type="button"
        onClick={focus.openOverlay}
        className="pointer-events-auto flex min-h-12 items-center gap-3 rounded-full bg-accent py-2 pl-4 pr-5 text-sm font-medium text-on-accent shadow-lg shadow-black/40"
      >
        <span className={`h-2.5 w-2.5 rounded-full bg-on-accent ${paused ? 'opacity-50' : 'animate-pulse'}`} aria-hidden="true" />
        <span className="tabular">
          {paused ? 'Paused' : session.phase === 'focus' ? 'Focus' : 'Break'} · {formatClock(engine.remainingMs(session, now))}
        </span>
        <span className="opacity-60" aria-hidden="true">
          |
        </span>
        Return to timer
      </button>
    </div>
  )
}
