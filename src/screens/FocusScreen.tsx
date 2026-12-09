import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { Scene } from '../components/scenes/Scene'
import { PageHeader, SectionTitle, Segmented } from '../components/ui'
import { buttonPrimary, iconButton, inputClass } from '../components/styles'
import { useData } from '../context/DataContext'
import { useFocus } from '../context/FocusContext'
import { useNow } from '../context/NowContext'
import { friendlyError, loadFocusEntries } from '../lib/api'
import { addDaysKey, toDateKey } from '../lib/dates'
import * as engine from '../lib/focus/engine'
import type { FocusEntry, FocusMode } from '../lib/focus/engine'
import {
  clampInt,
  LIMITS,
  prefillRounds,
  prefillTimerMinutes,
  remainingMinutes,
  TIMER_PRESETS,
} from '../lib/focus/prefill'
import { SCENES, type SceneId } from '../lib/focus/scenes'
import { dayRange, groupSessions, timelineBlocks, totalSeconds, uniqueEntries, weekRange } from '../lib/focus/stats'
import { formatClock, formatDayHeading, formatFocusSeconds, formatMinutes } from '../lib/format'
import { useTicker } from '../lib/hooks'
import { effectivePriority } from '../lib/priority'
import { sortTasks } from '../lib/today'
import { CATEGORIES } from '../lib/types'

const MODES = [
  { id: 'timer' as const, label: 'Timer' },
  { id: 'pomodoro' as const, label: 'Pomodoro' },
]

function NumberField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  suffix,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  min: number
  max: number
  suffix?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onChange(String(clampInt(Number(value), min, max)))}
          className={`${inputClass} w-20!`}
        />
        {suffix && <span className="text-sm text-ink-muted">{suffix}</span>}
      </div>
      <span className="text-[11px] text-ink-subtle">
        {min}–{max}
      </span>
    </div>
  )
}

/** Loads saved focus entries for a time span and adds the ones still waiting to be saved. */
function useFocusHistory(start: number, end: number) {
  const { pending, historyVersion } = useFocus()
  const [result, setResult] = useState<{ key: string; entries: FocusEntry[]; error: string | null }>({
    key: '',
    entries: [],
    error: null,
  })
  const key = `${start}-${end}-${historyVersion}`
  useEffect(() => {
    let active = true
    loadFocusEntries({ start, end })
      .then((entries) => active && setResult({ key, entries, error: null }))
      .catch((e) => active && setResult({ key, entries: [], error: friendlyError(e) }))
    return () => {
      active = false
    }
  }, [start, end, key])
  const entries = useMemo(() => uniqueEntries([...result.entries, ...pending]), [result.entries, pending])
  return { entries, loading: result.key !== key && result.key === '', error: result.error }
}

function FocusSetup() {
  const [params] = useSearchParams()
  const { tasks } = useData()
  const focus = useFocus()
  const { prefs, setPrefs } = focus
  const now = useNow()

  const openTasks = useMemo(() => sortTasks(tasks.filter((t) => !t.completed_at), now), [tasks, now])
  const requested = params.get('task')
  const [taskId, setTaskId] = useState<string>(() =>
    requested && openTasks.some((t) => t.id === requested) ? requested : '',
  )
  const [mode, setMode] = useState<FocusMode>(prefs.mode)
  const [background, setBackground] = useState<SceneId>(prefs.background)
  const [focusLen, setFocusLen] = useState(String(prefs.pomodoro.focusMinutes))
  const [shortBreak, setShortBreak] = useState(String(prefs.pomodoro.shortBreakMinutes))
  const [longBreak, setLongBreak] = useState(String(prefs.pomodoro.longBreakMinutes))

  const task = openTasks.find((t) => t.id === taskId)
  const remaining = task ? remainingMinutes(task.estimate_minutes, focus.focusedSecondsFor(task.id)) : null

  const prefillFor = (id: string) => {
    const t = openTasks.find((x) => x.id === id)
    if (!t) return { timer: String(prefs.timerMinutes), rounds: String(prefs.pomodoro.rounds) }
    const left = remainingMinutes(t.estimate_minutes, focus.focusedSecondsFor(t.id))
    return {
      timer: String(prefillTimerMinutes(left)),
      rounds: String(prefillRounds(left, clampInt(Number(focusLen), LIMITS.focus.min, LIMITS.focus.max))),
    }
  }
  const [timerLen, setTimerLen] = useState(() => prefillFor(taskId).timer)
  const [rounds, setRounds] = useState(() => prefillFor(taskId).rounds)

  const chooseTask = (id: string) => {
    setTaskId(id)
    const fill = prefillFor(id)
    setTimerLen(fill.timer)
    setRounds(fill.rounds)
  }

  const start = () => {
    const pomodoro = {
      focusMinutes: clampInt(Number(focusLen), LIMITS.focus.min, LIMITS.focus.max),
      shortBreakMinutes: clampInt(Number(shortBreak), LIMITS.break.min, LIMITS.break.max),
      longBreakMinutes: clampInt(Number(longBreak), LIMITS.break.min, LIMITS.break.max),
      rounds: clampInt(Number(rounds), LIMITS.rounds.min, LIMITS.rounds.max),
    }
    const timerMinutes = clampInt(Number(timerLen), LIMITS.timer.min, LIMITS.timer.max)
    setPrefs({ mode, timerMinutes, pomodoro, background })
    focus.start({ mode, timerMinutes, pomodoro, taskId: task?.id ?? null, taskName: task?.name ?? null }, background)
  }

  const busy = Boolean(focus.session)

  return (
    <div className="flex flex-col gap-5 rounded-2xl bg-surface p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="focus-task" className="text-sm font-medium text-ink-muted">
          Task
        </label>
        <select id="focus-task" className={inputClass} value={taskId} onChange={(e) => chooseTask(e.target.value)}>
          <option value="">No task</option>
          {CATEGORIES.map((cat) => {
            const list = openTasks.filter((t) => t.category === cat.id)
            if (!list.length) return null
            return (
              <optgroup key={cat.id} label={cat.label}>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {effectivePriority(t, now) === 'high' ? ' (High)' : ''}
                  </option>
                ))}
              </optgroup>
            )
          })}
        </select>
        {task && (
          <p className="text-xs text-ink-muted">
            {remaining === null
              ? 'This task has no time estimate.'
              : remaining === 0
                ? `No time left on the ${formatMinutes(task.estimate_minutes ?? 0)} estimate.`
                : `${formatMinutes(remaining)} left of the ${formatMinutes(task.estimate_minutes ?? 0)} estimate.`}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink-muted">Mode</span>
        <Segmented
          label="Focus mode"
          value={mode}
          options={MODES}
          onChange={(m) => {
            setMode(m)
            setPrefs({ ...prefs, mode: m })
          }}
        />
      </div>

      {mode === 'timer' ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink-muted" id="timer-presets">
            Length
          </span>
          <div className="flex flex-wrap items-end gap-2" role="group" aria-labelledby="timer-presets">
            {TIMER_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={Number(timerLen) === m}
                onClick={() => setTimerLen(String(m))}
                className={`min-h-11 min-w-14 rounded-full border px-3 text-sm font-medium ${
                  Number(timerLen) === m ? 'border-accent bg-accent-soft text-on-accent-soft' : 'border-line text-ink hover:bg-raised'
                }`}
              >
                {m} min
              </button>
            ))}
            <NumberField
              id="timer-custom"
              label="Custom"
              value={timerLen}
              onChange={setTimerLen}
              min={LIMITS.timer.min}
              max={LIMITS.timer.max}
              suffix="min"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <NumberField id="pomo-focus" label="Focus" value={focusLen} onChange={setFocusLen} min={LIMITS.focus.min} max={LIMITS.focus.max} suffix="min" />
          <NumberField id="pomo-short" label="Short break" value={shortBreak} onChange={setShortBreak} min={LIMITS.break.min} max={LIMITS.break.max} suffix="min" />
          <NumberField id="pomo-long" label="Long break" value={longBreak} onChange={setLongBreak} min={LIMITS.break.min} max={LIMITS.break.max} suffix="min" />
          <NumberField id="pomo-rounds" label="Rounds" value={rounds} onChange={setRounds} min={LIMITS.rounds.min} max={LIMITS.rounds.max} />
          <p className="col-span-full text-xs text-ink-subtle">
            A long break comes after every 4th round. No break after the last round; the next round starts on its own.
          </p>
        </div>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-muted">Background</legend>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Background">
          {SCENES.map((scene) => {
            const selected = scene.id === background
            return (
              <button
                key={scene.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={scene.name}
                title={scene.name}
                onClick={() => {
                  setBackground(scene.id)
                  setPrefs({ ...prefs, background: scene.id })
                }}
                className={`relative aspect-[4/3] overflow-hidden rounded-xl ring-offset-2 ring-offset-surface ${
                  selected ? 'ring-[3px] ring-accent' : 'ring-1 ring-line'
                }`}
              >
                <Scene scene={scene.id} still />
                {selected && (
                  <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-ink-subtle">{SCENES.find((s) => s.id === background)?.name}</p>
      </fieldset>

      <button type="button" className={`${buttonPrimary} min-h-12 text-base`} onClick={start} disabled={busy}>
        <Icon name="play" className="h-5 w-5" />
        Start
      </button>
      {busy && <p className="-mt-3 text-center text-xs text-ink-muted">Only one session at a time — end the current one first.</p>}
    </div>
  )
}

function ActiveSessionCard() {
  const focus = useFocus()
  const session = focus.session
  const now = useTicker(1000, Boolean(session))
  if (!session) return null
  return (
    <div className="mb-4 flex items-center gap-4 rounded-2xl bg-accent-soft p-4 text-on-accent-soft">
      <Icon name="focus" className="h-8 w-8 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Session in progress</div>
        <div className="truncate text-sm opacity-90">
          {session.taskName ?? 'No task'} ·{' '}
          <span className="tabular">{formatClock(engine.remainingMs(session, now))}</span> left
        </div>
      </div>
      <button type="button" className={buttonPrimary} onClick={focus.openOverlay}>
        Return to timer
      </button>
    </div>
  )
}

function HistorySection() {
  const now = useNow()
  const focus = useFocus()
  const today = toDateKey(now)
  const [day, setDay] = useState(today)
  const [confirmDelete, setConfirmDelete] = useState<{ sessionId: string; seconds: number } | null>(null)
  const week = weekRange(now)
  const dayR = dayRange(day)
  const { entries, error } = useFocusHistory(Math.min(week.start, dayR.start), Math.max(week.end, dayR.end))

  const todayTotal = totalSeconds(entries, dayRange(today))
  const weekTotal = totalSeconds(entries, week)
  const blocks = timelineBlocks(entries, day)
  const sessions = groupSessions(entries, dayR)
  const hours = [0, 3, 6, 9, 12, 15, 18, 21]
  const nowPct = day === today ? ((now.getTime() - dayR.start) / (dayR.end - dayR.start)) * 100 : null
  const scroller = useRef<HTMLDivElement>(null)
  const focusPct = blocks[0]?.left ?? nowPct ?? 33

  // Scroll the timeline so the first focus block (or "now") is in view.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    el.scrollLeft = Math.max(0, (focusPct / 100) * el.scrollWidth - el.clientWidth / 3)
  }, [focusPct, day])

  return (
    <>
      <SectionTitle>Your focus</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface p-4">
          <div className="text-xs text-ink-muted">Today</div>
          <div className="tabular text-2xl text-ink">{formatFocusSeconds(todayTotal)}</div>
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <div className="text-xs text-ink-muted">This week (Mon–Sun)</div>
          <div className="tabular text-2xl text-ink">{formatFocusSeconds(weekTotal)}</div>
        </div>
      </div>

      <div className="mt-3 rounded-2xl bg-surface p-3">
        <div className="flex items-center">
          <button type="button" className={iconButton} aria-label="Previous day" onClick={() => setDay((d) => addDaysKey(d, -1))}>
            <Icon name="chevronLeft" />
          </button>
          <h3 className="flex-1 text-center font-medium text-ink" aria-live="polite">
            {formatDayHeading(day, now)}
          </h3>
          <button
            type="button"
            className={iconButton}
            aria-label="Next day"
            disabled={day >= today}
            onClick={() => setDay((d) => addDaysKey(d, 1))}
          >
            <Icon name="chevronRight" />
          </button>
        </div>

        <div ref={scroller} className="overflow-x-auto pb-1">
          <div className="relative min-w-[560px] px-1 pt-2">
            <div
              className="relative h-10 rounded-lg bg-raised"
              role="img"
              aria-label={
                blocks.length
                  ? `Timeline: focused at ${sessions
                      .map((s) => new Date(s.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))
                      .join(', ')}`
                  : 'Timeline: no focus this day'
              }
            >
              {hours.map((h) => (
                <span key={h} className="absolute bottom-0 top-0 w-px bg-line/70" style={{ left: `${(h / 24) * 100}%` }} />
              ))}
              {blocks.map((b) => (
                <span
                  key={b.entry.id}
                  className="absolute bottom-1 top-1 rounded bg-accent"
                  style={{ left: `${b.left}%`, width: `${b.width}%` }}
                  title={`${new Date(b.entry.started_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · ${formatFocusSeconds(b.entry.seconds)}`}
                />
              ))}
              {nowPct !== null && (
                <span className="absolute -bottom-1 -top-1 w-0.5 rounded bg-high" style={{ left: `${nowPct}%` }} aria-hidden="true" />
              )}
            </div>
            <div className="relative mt-1 h-4 text-[11px] text-ink-subtle" aria-hidden="true">
              {hours.map((h) => (
                <span key={h} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${(h / 24) * 100}%` }}>
                  {new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })}
                </span>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="px-2 pt-2 text-sm text-high">{error}</p>}

        <h4 className="px-2 pb-1 pt-4 text-sm font-medium text-ink-muted">Sessions</h4>
        {sessions.length === 0 ? (
          <p className="px-2 pb-2 text-sm text-ink-subtle">No focus sessions {day === today ? 'yet today' : 'this day'}.</p>
        ) : (
          <ul className="flex flex-col">
            {sessions.map((s) => (
              <li key={s.sessionId} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-raised/50">
                <span className="h-8 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-ink">{s.taskName ?? 'No task'}</div>
                  <div className="tabular text-xs text-ink-muted">
                    {new Date(s.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} –{' '}
                    {new Date(s.end).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} ·{' '}
                    {formatFocusSeconds(s.seconds)} · {s.mode === 'pomodoro' ? `Pomodoro, ${s.rounds} ${s.rounds === 1 ? 'round' : 'rounds'}` : 'Timer'}
                    {focus.pending.some((e) => e.session_id === s.sessionId) && ' · saving…'}
                  </div>
                </div>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Delete the ${formatFocusSeconds(s.seconds)} session on ${s.taskName ?? 'no task'}`}
                  onClick={() => setConfirmDelete({ sessionId: s.sessionId, seconds: s.seconds })}
                  disabled={focus.session?.id === s.sessionId}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this session?"
          confirmLabel="Delete"
          danger
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            try {
              await focus.deleteSession(confirmDelete.sessionId)
            } finally {
              setConfirmDelete(null)
            }
          }}
        >
          {formatFocusSeconds(confirmDelete.seconds)} of focus will be removed from your history and from the task’s total.
        </ConfirmDialog>
      )}
    </>
  )
}

export function FocusScreen() {
  const [params] = useSearchParams()
  const { status } = useData()
  return (
    <>
      <PageHeader title="Focus" />
      <main className="mx-auto max-w-2xl px-4 pb-12 pt-3">
        <ActiveSessionCard />
        {status === 'ready' ? <FocusSetup key={params.get('task') ?? ''} /> : null}
        <HistorySection />
      </main>
    </>
  )
}
