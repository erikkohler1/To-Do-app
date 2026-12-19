import { Link, useNavigate } from 'react-router'
import { useData } from '../context/DataContext'
import { useNow } from '../context/NowContext'
import { formatDue } from '../lib/format'
import { effectivePriority, isOverdue, PRIORITY_LABEL, priorityLockReason } from '../lib/priority'
import { formatRepeat, isRepeating } from '../lib/repeat'
import type { Task } from '../lib/types'
import { Icon } from './Icon'
import { CompleteCheckbox, OverdueTag, TimeVsEstimate } from './TaskBits'
import { PRIORITY_STYLE } from './styles'

/** One task in a list: checkbox, name, priority, due date, time, and a Start button. */
export function TaskRow({ task, showLocation }: { task: Task; showLocation?: string }) {
  const now = useNow()
  const navigate = useNavigate()
  const { setTaskCompleted } = useData()
  const done = Boolean(task.completed_at)
  const priority = effectivePriority(task, now)
  const overdue = isOverdue(task, now)
  const forced = priorityLockReason(task, now)

  return (
    <li
      className="group relative flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-raised/60"
      onClick={() => navigate(`/tasks/${task.id}`)}
    >
      <span
        className={`absolute bottom-2 left-0 top-2 w-1 rounded-full ${done ? 'bg-line' : PRIORITY_STYLE[priority].bar}`}
        aria-hidden="true"
      />
      <div className="pt-0.5">
        <CompleteCheckbox task={task} onToggle={(value) => void setTaskCompleted(task.id, value).catch(() => {})} />
      </div>
      <div className="min-w-0 flex-1">
        <Link
          to={`/tasks/${task.id}`}
          onClick={(e) => e.stopPropagation()}
          className={`block truncate text-[15px] leading-6 ${done ? 'text-ink-subtle line-through' : 'text-ink'}`}
        >
          {task.name}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
          {!done && (
            <span className={`inline-flex items-center gap-1 font-medium ${PRIORITY_STYLE[priority].text}`}>
              {forced ? <Icon name="lock" className="h-3 w-3" /> : <span className={`h-2 w-2 rounded-full ${PRIORITY_STYLE[priority].bar}`} />}
              {PRIORITY_LABEL[priority]}
              {forced && <span className="sr-only"> ({forced}, locked)</span>}
            </span>
          )}
          {task.due_date && (
            <span className={overdue ? 'font-medium text-high' : undefined}>
              {task.date_type === 'do' ? 'Do: ' : <span className="sr-only">Due </span>}
              {formatDue(task.due_date, task.due_time, now)}
            </span>
          )}
          {isRepeating(task) && (
            <span className="inline-flex items-center gap-1">
              <Icon name="repeat" className="h-3 w-3" />
              {formatRepeat(task.repeat_days)}
            </span>
          )}
          {overdue && <OverdueTag />}
          <TimeVsEstimate task={task} />
          {(task.links.length > 0 || task.files.length > 0) && (
            <span className="inline-flex items-center gap-0.5" aria-label={`${task.links.length + task.files.length} materials`}>
              <Icon name="paperclip" className="h-3.5 w-3.5" />
              <span aria-hidden="true">{task.links.length + task.files.length}</span>
            </span>
          )}
          {showLocation && <span className="truncate">{showLocation}</span>}
        </div>
      </div>
      {!done && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            navigate(`/focus?task=${task.id}`)
          }}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-line px-3 text-xs font-medium text-accent hover:bg-accent/10"
          aria-label={`Start focus on “${task.name}”`}
        >
          <Icon name="play" className="h-3.5 w-3.5" />
          Start
        </button>
      )}
    </li>
  )
}
