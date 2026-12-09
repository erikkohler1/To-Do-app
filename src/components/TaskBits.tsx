import { useFocus } from '../context/FocusContext'
import { useNow } from '../context/NowContext'
import { formatFocusSeconds, formatMinutes, spokenMinutes } from '../lib/format'
import { effectivePriority, isOverdue, PRIORITY_LABEL, priorityLockReason } from '../lib/priority'
import type { Priority, Task } from '../lib/types'
import { Icon } from './Icon'
import { PRIORITY_STYLE } from './styles'

/** Round checkbox that marks a task done / not done. */
export function CompleteCheckbox({
  task,
  onToggle,
  size = 'md',
}: {
  task: Task
  onToggle: (done: boolean) => void
  size?: 'md' | 'lg'
}) {
  const now = useNow()
  const done = Boolean(task.completed_at)
  const priority = effectivePriority(task, now)
  const dim = size === 'lg' ? 'h-7 w-7' : 'h-6 w-6'
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Mark “${task.name}” as not done` : `Mark “${task.name}” as done`}
      onClick={(e) => {
        e.stopPropagation()
        onToggle(!done)
      }}
      className="-m-2.5 flex shrink-0 items-center justify-center rounded-full p-2.5"
    >
      <span
        className={`flex ${dim} items-center justify-center rounded-full border-2 transition-colors ${
          done
            ? 'border-ink-subtle bg-ink-subtle text-canvas'
            : `${PRIORITY_STYLE[priority].border} hover:bg-raised`
        }`}
      >
        {done && <Icon name="check" className="h-4 w-4" />}
      </span>
    </button>
  )
}

export function PriorityPill({ priority, note }: { priority: Priority; note?: string | null }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${PRIORITY_STYLE[priority].chip}`}
    >
      {note && <Icon name="lock" className="h-3 w-3" />}
      {PRIORITY_LABEL[priority]}
      {note && <span className="font-medium">({note})</span>}
    </span>
  )
}

export function OverdueTag() {
  return (
    <span className="inline-flex items-center rounded-full bg-high-chip px-2 py-0.5 text-xs font-semibold text-on-high-chip">
      Overdue
    </span>
  )
}

/** Shows the effective priority, with the lock note when the forced-high rule applies. */
export function EffectivePriority({ task }: { task: Task }) {
  const now = useNow()
  const reason = priorityLockReason(task, now)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <PriorityPill priority={effectivePriority(task, now)} note={reason} />
      {isOverdue(task, now) && <OverdueTag />}
    </span>
  )
}

/** Estimated time vs. actual focused time, e.g. "1h 15m / 2h". */
export function TimeVsEstimate({ task, always }: { task: Task; always?: boolean }) {
  const { focusedSecondsFor } = useFocus()
  const seconds = focusedSecondsFor(task.id)
  const estimate = task.estimate_minutes
  if (!always && !estimate && seconds < 60) return null
  const spoken = `Focused ${spokenMinutes(Math.floor(seconds / 60))}${
    estimate ? ` of ${spokenMinutes(estimate)} estimated` : ', no estimate'
  }`
  const over = estimate ? seconds / 60 > estimate : false
  return (
    <span className="inline-flex items-center gap-1 tabular" aria-label={spoken} title={spoken}>
      <Icon name="clock" className="h-3.5 w-3.5" />
      <span aria-hidden="true">
        <span className={over ? 'text-high' : undefined}>{formatFocusSeconds(seconds)}</span>
        {' / '}
        {estimate ? formatMinutes(estimate) : '—'}
      </span>
    </span>
  )
}
