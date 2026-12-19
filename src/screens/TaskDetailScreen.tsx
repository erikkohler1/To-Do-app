import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { CompleteCheckbox, EffectivePriority, PriorityPill } from '../components/TaskBits'
import { PageHeader, Spinner } from '../components/ui'
import { buttonDanger, buttonOutline, buttonPrimary, iconButton } from '../components/styles'
import { useData } from '../context/DataContext'
import { useFocus } from '../context/FocusContext'
import { useNow } from '../context/NowContext'
import { useToast } from '../context/ToastContext'
import { friendlyError } from '../lib/api'
import { locationLabel } from '../lib/folders'
import { formatBytes, formatDue, formatFocusSeconds, formatMinutes } from '../lib/format'
import { linkDisplayName, safeHref } from '../lib/links'
import { formatRepeat, isRepeating } from '../lib/repeat'
import type { Task } from '../lib/types'

function DetailRow({ icon, label, children }: { icon: Parameters<typeof Icon>[0]['name']; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-3">
      <Icon name={icon} className="mt-0.5 h-5 w-5 shrink-0 text-ink-subtle" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium uppercase tracking-wide text-ink-subtle">{label}</div>
        <div className="mt-0.5 text-ink">{children}</div>
      </div>
    </div>
  )
}

/** Signed links (valid 1 hour) for this task's private files. */
function useSignedUrls(task: Task | undefined) {
  const { getSignedUrls } = useData()
  const [result, setResult] = useState<{ key: string; urls: Record<string, string>; error: string | null }>({
    key: '',
    urls: {},
    error: null,
  })
  const key = task ? task.files.map((f) => f.storage_path).join('|') : ''
  useEffect(() => {
    if (!task || !task.files.length) return
    let active = true
    getSignedUrls(task.files)
      .then((urls) => active && setResult({ key, urls, error: null }))
      .catch((e) => active && setResult({ key, urls: {}, error: friendlyError(e) }))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, getSignedUrls])
  const empty: { urls: Record<string, string>; error: string | null } = { urls: {}, error: null }
  return result.key === key ? result : empty
}

export function TaskDetailScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const now = useNow()
  const { tasks, folders, status, setTaskCompleted, deleteTask } = useData()
  const { focusedSecondsFor } = useFocus()
  const { showToast } = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const task = tasks.find((t) => t.id === id)
  const { urls, error: urlError } = useSignedUrls(task)

  if (status === 'loading') return <Spinner label="Loading task" />
  if (!task) {
    return (
      <>
        <PageHeader title="Task not found" back="/today" />
        <p className="p-6 text-ink-muted">This task may have been deleted.</p>
      </>
    )
  }

  const done = Boolean(task.completed_at)
  const focused = focusedSecondsFor(task.id)

  return (
    <>
      <PageHeader
        title=""
        back
        actions={
          <>
            <Link to={`/tasks/${task.id}/edit`} className={iconButton} aria-label="Edit task">
              <Icon name="edit" />
            </Link>
            <button type="button" className={iconButton} aria-label="Delete task" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" />
            </button>
          </>
        }
      />
      <main className="mx-auto max-w-2xl px-4 pb-12">
        <div className="flex items-start gap-4 pt-3">
          <div className="pt-1.5">
            <CompleteCheckbox
              task={task}
              size="lg"
              onToggle={(value) => {
                void setTaskCompleted(task.id, value)
                  .then(({ nextDate }) => {
                    if (!nextDate) showToast(value ? 'Marked as done' : 'Marked as not done')
                  })
                  .catch(() => {})
              }}
            />
          </div>
          <h2 className={`min-w-0 flex-1 break-words text-2xl ${done ? 'text-ink-subtle line-through' : 'text-ink'}`}>
            {task.name}
          </h2>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 pl-11">
          {done ? (
            <>
              <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs font-semibold text-ink-muted">Completed</span>
              <PriorityPill priority={task.priority} />
            </>
          ) : (
            <EffectivePriority task={task} />
          )}
        </div>

        {!done && (
          <div className="mt-5 flex flex-wrap gap-2 pl-11">
            <button type="button" className={buttonPrimary} onClick={() => navigate(`/focus?task=${task.id}`)}>
              <Icon name="play" className="h-4 w-4" />
              Start focus
            </button>
            <button
              type="button"
              className={buttonOutline}
              onClick={() => {
                void setTaskCompleted(task.id, true)
                  .then(({ nextDate }) => {
                    if (!nextDate) showToast('Marked as done')
                  })
                  .catch(() => {})
              }}
            >
              <Icon name="check" className="h-4 w-4" />
              Mark as done
            </button>
          </div>
        )}

        <div className="mt-4 divide-y divide-line/60 border-t border-line/60">
          <DetailRow icon="folder" label="Category and folder">
            {locationLabel(folders, task.category, task.folder_id)}
          </DetailRow>
          <DetailRow icon="calendar" label={task.due_date && task.date_type === 'do' ? 'Do' : 'Due'}>
            {task.due_date ? formatDue(task.due_date, task.due_time, now) : <span className="text-ink-subtle">No date</span>}
            {isRepeating(task) && <span className="text-ink-muted"> · {formatRepeat(task.repeat_days)}</span>}
          </DetailRow>
          <DetailRow icon="clock" label="Estimated vs. focused">
            <span className="tabular">
              {task.estimate_minutes ? formatMinutes(task.estimate_minutes) : 'No estimate'} estimated ·{' '}
              {formatFocusSeconds(focused)} focused
            </span>
            {task.estimate_minutes ? (
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-raised"
                role="progressbar"
                aria-label="Focused time compared with the estimate"
                aria-valuemin={0}
                aria-valuemax={task.estimate_minutes}
                aria-valuenow={Math.min(task.estimate_minutes, Math.floor(focused / 60))}
              >
                <div
                  className={`h-full rounded-full ${focused / 60 > task.estimate_minutes ? 'bg-high' : 'bg-accent'}`}
                  style={{ width: `${Math.min(100, (focused / 60 / task.estimate_minutes) * 100)}%` }}
                />
              </div>
            ) : null}
          </DetailRow>
          {(task.links.length > 0 || task.files.length > 0) && (
            <DetailRow icon="paperclip" label="Materials">
              <ul className="flex flex-col gap-1.5">
                {task.links.map((link, i) => (
                  <li key={`${link.url}-${i}`}>
                    <a
                      href={safeHref(link.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 text-accent underline-offset-2 hover:underline"
                    >
                      <Icon name="link" className="h-4 w-4 shrink-0" />
                      <span className="truncate">{linkDisplayName(link.url, link.label)}</span>
                      <Icon name="external" className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </li>
                ))}
                {task.files.map((file) => {
                  const url = urls[file.storage_path]
                  return (
                    <li key={file.id}>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 text-accent underline-offset-2 hover:underline"
                        >
                          <Icon name="file" className="h-4 w-4 shrink-0" />
                          <span className="truncate">{file.file_name}</span>
                          <span className="shrink-0 text-xs text-ink-subtle">{formatBytes(file.size_bytes)}</span>
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-ink-muted">
                          <Icon name="file" className="h-4 w-4 shrink-0" />
                          <span className="truncate">{file.file_name}</span>
                          <span className="text-xs text-ink-subtle">{urlError ? '(couldn’t get link)' : '(getting link…)'}</span>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </DetailRow>
          )}
          <DetailRow icon="notes" label="Notes">
            {task.notes.trim() ? (
              <p className="whitespace-pre-wrap break-words">{task.notes}</p>
            ) : (
              <span className="text-ink-subtle">No notes</span>
            )}
          </DetailRow>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <Link to={`/tasks/${task.id}/edit`} className={buttonOutline}>
            <Icon name="edit" className="h-4 w-4" />
            Edit
          </Link>
          <button type="button" className={buttonDanger} onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" className="h-4 w-4" />
            Delete
          </button>
        </div>
      </main>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this task?"
          confirmLabel="Delete"
          danger
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            try {
              await deleteTask(task.id)
              showToast('Task deleted')
              navigate('/today', { replace: true })
            } catch (e) {
              showToast(friendlyError(e), 'error')
              setConfirmDelete(false)
            }
          }}
        >
          “{task.name}”{task.files.length ? ` and its ${task.files.length} attached file${task.files.length === 1 ? '' : 's'}` : ''} will
          be deleted. Your focus history is kept. This can’t be undone.
        </ConfirmDialog>
      )}
    </>
  )
}
