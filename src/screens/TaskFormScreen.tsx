import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { LocationPicker, type Location } from '../components/LocationPicker'
import { PriorityPill } from '../components/TaskBits'
import { PageHeader, Segmented, Spinner } from '../components/ui'
import { buttonDanger, buttonOutline, buttonPrimary, iconButton, inputClass } from '../components/styles'
import { useData } from '../context/DataContext'
import { useNow } from '../context/NowContext'
import { useToast } from '../context/ToastContext'
import { friendlyError } from '../lib/api'
import { isDateKey } from '../lib/dates'
import { fileSizeError } from '../lib/files'
import { locationLabel } from '../lib/folders'
import { formatBytes, formatDue } from '../lib/format'
import { normalizeUrl } from '../lib/links'
import { PRIORITY_LABEL, priorityLockReason } from '../lib/priority'
import { formatRepeat, MAX_REPEAT_DAYS, nextRepeatDate } from '../lib/repeat'
import { KEYS, readJSON, writeJSON } from '../lib/storage'
import type { DateType, Priority, Task, TaskFile, TaskInput } from '../lib/types'
import { uuid } from '../lib/uuid'

interface LinkDraft {
  key: string
  url: string
  label: string
  error?: string
}

interface NewFile {
  key: string
  file: File
}

const DATE_TYPE_OPTIONS = [
  { id: 'due' as const, label: 'Due date' },
  { id: 'do' as const, label: 'Do date' },
]

const REPEAT_OPTIONS = [
  { id: 'no' as const, label: 'Doesn’t repeat' },
  { id: 'yes' as const, label: 'Repeats' },
]

const REPEAT_UNITS = [
  { id: 'days' as const, label: 'Days' },
  { id: 'weeks' as const, label: 'Weeks' },
]

const PRIORITY_OPTIONS = [
  { id: 'low' as const, label: 'Low', className: 'bg-low-chip text-on-low-chip' },
  { id: 'medium' as const, label: 'Medium', className: 'bg-medium-chip text-on-medium-chip' },
  { id: 'high' as const, label: 'High', className: 'bg-high-chip text-on-high-chip' },
]

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink-muted">
          {label}
        </label>
      ) : (
        <span className="text-sm font-medium text-ink-muted">{label}</span>
      )}
      {children}
      {hint && <div className="text-xs text-ink-subtle">{hint}</div>}
    </div>
  )
}

/** Wrapper: loads the task when editing, then shows the form. */
export function TaskFormScreen() {
  const { id } = useParams()
  const { tasks, status } = useData()
  if (id) {
    if (status === 'loading') return <Spinner label="Loading task" />
    const task = tasks.find((t) => t.id === id)
    if (!task) {
      return (
        <>
          <PageHeader title="Task not found" back="/today" />
          <p className="p-6 text-ink-muted">This task may have been deleted.</p>
        </>
      )
    }
    return <TaskForm key={task.id} task={task} />
  }
  return <TaskForm />
}

function TaskForm({ task }: { task?: Task }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const now = useNow()
  const { folders, createTask, updateTask, deleteTask } = useData()
  const { showToast } = useToast()
  const fileInput = useRef<HTMLInputElement>(null)

  const initialLocation = useMemo<Location>(() => {
    if (task) return { category: task.category, folderId: task.folder_id }
    const last = readJSON<Location | null>(KEYS.lastLocation, null)
    if (last && (last.category === 'personal' || last.category === 'work')) {
      const folderOk = !last.folderId || folders.some((f) => f.id === last.folderId && f.category === last.category)
      return { category: last.category, folderId: folderOk ? last.folderId : null }
    }
    return { category: 'personal', folderId: null }
  }, [task, folders])

  const presetDue = params.get('due')
  const [name, setName] = useState(task?.name ?? '')
  const [location, setLocation] = useState<Location>(initialLocation)
  const [dueDate, setDueDate] = useState(task?.due_date ?? (presetDue && isDateKey(presetDue) ? presetDue : ''))
  const [dateType, setDateType] = useState<DateType>(task?.date_type ?? 'due')
  const [dueTime, setDueTime] = useState(task?.due_time ?? '')
  const savedRepeat = task?.repeat_days ?? null
  const [repeats, setRepeats] = useState(savedRepeat !== null)
  const [repeatUnit, setRepeatUnit] = useState<'days' | 'weeks'>(savedRepeat && savedRepeat % 7 ? 'days' : 'weeks')
  const [repeatCount, setRepeatCount] = useState(
    savedRepeat ? String(savedRepeat % 7 ? savedRepeat : savedRepeat / 7) : '1',
  )
  const [repeatError, setRepeatError] = useState('')
  const [hours, setHours] = useState(task?.estimate_minutes ? String(Math.floor(task.estimate_minutes / 60)) : '')
  const [minutes, setMinutes] = useState(task?.estimate_minutes ? String(task.estimate_minutes % 60) : '')
  const [pickedPriority, setPickedPriority] = useState<Priority | null>(task?.priority ?? null)
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [links, setLinks] = useState<LinkDraft[]>(
    () => task?.links.map((l) => ({ key: uuid(), url: l.url, label: l.label })) ?? [],
  )
  const [keptFiles, setKeptFiles] = useState<TaskFile[]>(task?.files ?? [])
  const [newFiles, setNewFiles] = useState<NewFile[]>([])
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [nameError, setNameError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [estimateError, setEstimateError] = useState('')

  const lockReason = priorityLockReason(
    {
      due_date: dueDate || null,
      date_type: dateType,
      due_time: dueDate && dueTime ? dueTime : null,
      completed_at: task?.completed_at ?? null,
    },
    now,
  )

  const repeatOn = dateType === 'do' && repeats
  const repeatTotal = Number(repeatCount) * (repeatUnit === 'weeks' ? 7 : 1)
  const repeatValid = Number.isInteger(repeatTotal) && repeatTotal >= 1 && repeatTotal <= MAX_REPEAT_DAYS

  // A repeating task rests between its days, so a new one starts out Low.
  const priority = pickedPriority ?? (repeatOn ? 'low' : 'medium')

  const changeRepeats = (value: 'yes' | 'no') => {
    setRepeats(value === 'yes')
    setRepeatError('')
  }

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(task ? `/tasks/${task.id}` : '/today', { replace: true })
  }

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const errors: string[] = []
    const accepted: NewFile[] = []
    for (const file of Array.from(list)) {
      const error = fileSizeError(file)
      if (error) errors.push(error)
      else accepted.push({ key: uuid(), file })
    }
    setFileErrors(errors)
    setNewFiles((prev) => [...prev, ...accepted])
    if (fileInput.current) fileInput.current.value = ''
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    let ok = true
    if (!name.trim()) {
      setNameError('Please give the task a name.')
      ok = false
    } else setNameError('')

    const h = hours.trim() === '' ? 0 : Number(hours)
    const m = minutes.trim() === '' ? 0 : Number(minutes)
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59 || h > 999) {
      setEstimateError('Use whole numbers: up to 999 hours and 0–59 minutes.')
      ok = false
    } else setEstimateError('')

    if (repeatOn && !dueDate) {
      setRepeatError('Pick the first do date above.')
      ok = false
    } else if (repeatOn && !repeatValid) {
      setRepeatError('Use a whole number, up to 365 days or 52 weeks.')
      ok = false
    } else setRepeatError('')

    const checkedLinks = links.map((l) => {
      if (!l.url.trim()) return { ...l, error: undefined }
      const url = normalizeUrl(l.url)
      return url ? { ...l, url, error: undefined } : { ...l, error: 'This doesn’t look like a web address.' }
    })
    setLinks(checkedLinks)
    if (checkedLinks.some((l) => l.error)) ok = false
    if (!ok) return

    const total = h * 60 + m
    const input: TaskInput = {
      name: name.trim(),
      category: location.category,
      folder_id: location.folderId,
      notes,
      due_date: dueDate || null,
      date_type: dueDate ? dateType : 'due',
      repeat_days: dueDate && repeatOn ? repeatTotal : null,
      due_time: dueDate && dueTime ? dueTime : null,
      estimate_minutes: total > 0 ? total : null,
      priority,
      links: checkedLinks
        .filter((l) => l.url.trim())
        .map((l) => ({ url: l.url, label: l.label.trim() })),
    }

    setSaving(true)
    try {
      if (task) {
        const removed = task.files.filter((f) => !keptFiles.some((k) => k.id === f.id))
        await updateTask(task.id, input, { add: newFiles.map((f) => f.file), remove: removed })
        showToast('Task saved')
      } else {
        await createTask(input, newFiles.map((f) => f.file))
        writeJSON(KEYS.lastLocation, location)
        showToast('Task added')
      }
      goBack()
    } catch (e) {
      showToast(friendlyError(e), 'error')
      setSaving(false)
    }
  }

  const fileCount = keptFiles.length + newFiles.length

  return (
    <>
      <PageHeader
        title={task ? 'Edit task' : 'New task'}
        back={goBack}
        backLabel="Cancel"
        backIcon="close"
        actions={
          <button type="submit" form="task-form" className={`${buttonPrimary} mr-1`} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        }
      />
      <form
        id="task-form"
        onSubmit={submit}
        noValidate
        className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pb-16 pt-4"
      >
        <Field label="Name" htmlFor="task-name">
          <input
            id="task-name"
            className={`${inputClass} text-lg`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What do you need to do?"
            maxLength={300}
            required
            aria-required="true"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'task-name-error' : undefined}
            autoFocus={!task}
            enterKeyHint="done"
          />
          {nameError && (
            <p id="task-name-error" className="text-sm text-high">
              {nameError}
            </p>
          )}
        </Field>

        <Field label="Category and folder">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className={`${inputClass} flex items-center gap-2 text-left`}
            aria-label={`Category and folder: ${locationLabel(folders, location.category, location.folderId)}. Change`}
          >
            <Icon name="folder" className="h-4 w-4 shrink-0 text-ink-subtle" />
            <span className="min-w-0 flex-1 truncate">
              {locationLabel(folders, location.category, location.folderId)}
            </span>
            <Icon name="chevronRight" className="h-4 w-4 text-ink-subtle" />
          </button>
        </Field>

        <div className="flex flex-col gap-4">
          <Field
            label={dateType === 'do' ? 'Do date (optional)' : 'Due date (optional)'}
            htmlFor="task-due"
            hint={
              dateType === 'do'
                ? 'The day you plan to do it. High priority from that day on.'
                : 'The deadline. High priority from the day before.'
            }
          >
            <Segmented label="Date type" value={dateType} options={DATE_TYPE_OPTIONS} onChange={setDateType} />
            <div className="flex items-center gap-1">
              <input
                id="task-due"
                type="date"
                className={inputClass}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              {dueDate && (
                <button
                  type="button"
                  className={iconButton}
                  onClick={() => {
                    setDueDate('')
                    setDueTime('')
                  }}
                  aria-label="Clear date"
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          </Field>
          {dateType === 'do' && (
            <Field
              label="Repeat"
              hint={
                repeatOn && dueDate && repeatValid
                  ? `${formatRepeat(repeatTotal)}. High on the do date until you check it off, then ${PRIORITY_LABEL[priority]} until ${formatDue(nextRepeatDate(dueDate, repeatTotal, now), null, now)}.`
                  : undefined
              }
            >
              <Segmented label="Repeat" value={repeats ? 'yes' : 'no'} options={REPEAT_OPTIONS} onChange={changeRepeats} />
              {repeats && (
                <div className="flex items-center gap-2">
                  <span className="text-ink-muted">Every</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={repeatUnit === 'weeks' ? 52 : MAX_REPEAT_DAYS}
                    className={`${inputClass} w-20!`}
                    value={repeatCount}
                    onChange={(e) => setRepeatCount(e.target.value)}
                    aria-label="Repeat every"
                    aria-invalid={Boolean(repeatError)}
                  />
                  <div className="min-w-0 flex-1">
                    <Segmented label="Repeat unit" value={repeatUnit} options={REPEAT_UNITS} onChange={setRepeatUnit} />
                  </div>
                </div>
              )}
              {repeatError && <p className="text-sm text-high">{repeatError}</p>}
            </Field>
          )}
          <Field label="Time (optional)" htmlFor="task-time" hint={!dueDate ? 'Pick a date first.' : undefined}>
            <div className="flex items-center gap-1">
              <input
                id="task-time"
                type="time"
                className={inputClass}
                value={dueTime}
                disabled={!dueDate}
                onChange={(e) => setDueTime(e.target.value)}
              />
              {dueTime && (
                <button type="button" className={iconButton} onClick={() => setDueTime('')} aria-label="Clear time">
                  <Icon name="close" />
                </button>
              )}
            </div>
          </Field>
        </div>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium text-ink-muted">Time estimate (optional)</legend>
          <div className="flex items-center gap-2">
            <input
              id="task-hours"
              type="number"
              inputMode="numeric"
              min={0}
              max={999}
              className={`${inputClass} w-24!`}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="0"
              aria-label="Hours"
            />
            <span className="text-ink-muted">h</span>
            <input
              id="task-minutes"
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              step={5}
              className={`${inputClass} w-24!`}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="0"
              aria-label="Minutes"
            />
            <span className="text-ink-muted">m</span>
          </div>
          {estimateError && <p className="text-sm text-high">{estimateError}</p>}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <span id="priority-label" className="text-sm font-medium text-ink-muted">
            Priority
          </span>
          {lockReason ? (
            <div
              className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-3"
              aria-labelledby="priority-label"
            >
              <div>
                <PriorityPill priority="high" note={lockReason} />
              </div>
              <p className="text-xs text-ink-muted">
                {dateType === 'do'
                  ? 'Tasks with a do date of today or earlier are always High.'
                  : 'Tasks due today, tomorrow or earlier are always High.'}{' '}
                {repeatOn
                  ? 'After you check it off, it goes back to:'
                  : `Your pick (${PRIORITY_LABEL[priority]}) comes back if the date moves later.`}
              </p>
              {repeatOn && (
                <Segmented
                  label="Priority after checking off"
                  value={priority}
                  options={PRIORITY_OPTIONS}
                  onChange={setPickedPriority}
                />
              )}
            </div>
          ) : (
            <Segmented label="Priority" value={priority} options={PRIORITY_OPTIONS} onChange={setPickedPriority} />
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink-muted">Materials</span>
          {links.length > 0 && (
            <ul className="flex flex-col gap-3">
              {links.map((link, index) => (
                <li key={link.key} className="flex flex-col gap-1.5 rounded-lg border border-line p-2.5">
                  <div className="flex items-center gap-1">
                    <Icon name="link" className="h-4 w-4 shrink-0 text-ink-subtle" />
                    <input
                      className={inputClass}
                      type="url"
                      inputMode="url"
                      autoCapitalize="off"
                      autoCorrect="off"
                      placeholder="https://…"
                      aria-label={`Link ${index + 1} address`}
                      value={link.url}
                      aria-invalid={Boolean(link.error)}
                      onChange={(e) =>
                        setLinks((list) => list.map((l) => (l.key === link.key ? { ...l, url: e.target.value, error: undefined } : l)))
                      }
                    />
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`Remove link ${index + 1}`}
                      onClick={() => setLinks((list) => list.filter((l) => l.key !== link.key))}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                  <input
                    className={`${inputClass} ml-5 w-[calc(100%-1.25rem-2.75rem)]`}
                    placeholder="Label (optional)"
                    aria-label={`Link ${index + 1} label`}
                    value={link.label}
                    maxLength={200}
                    onChange={(e) =>
                      setLinks((list) => list.map((l) => (l.key === link.key ? { ...l, label: e.target.value } : l)))
                    }
                  />
                  {link.error && <p className="ml-5 text-sm text-high">{link.error}</p>}
                </li>
              ))}
            </ul>
          )}

          {fileCount > 0 && (
            <ul className="flex flex-col gap-1">
              {keptFiles.map((file) => (
                <li key={file.id} className="flex items-center gap-2 rounded-lg border border-line py-1 pl-3">
                  <Icon name="file" className="h-4 w-4 shrink-0 text-ink-subtle" />
                  <span className="min-w-0 flex-1 truncate text-sm">{file.file_name}</span>
                  <span className="shrink-0 text-xs text-ink-subtle">{formatBytes(file.size_bytes)}</span>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Remove file ${file.file_name}`}
                    onClick={() => setKeptFiles((list) => list.filter((f) => f.id !== file.id))}
                  >
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
              {newFiles.map(({ key, file }) => (
                <li key={key} className="flex items-center gap-2 rounded-lg border border-dashed border-line py-1 pl-3">
                  <Icon name="file" className="h-4 w-4 shrink-0 text-ink-subtle" />
                  <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                  <span className="shrink-0 text-xs text-ink-subtle">{formatBytes(file.size)} · new</span>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Remove file ${file.name}`}
                    onClick={() => setNewFiles((list) => list.filter((f) => f.key !== key))}
                  >
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {fileErrors.length > 0 && (
            <div role="alert" className="rounded-lg bg-high-chip/15 p-3 text-sm text-high">
              {fileErrors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonOutline}
              onClick={() => setLinks((list) => [...list, { key: uuid(), url: '', label: '' }])}
            >
              <Icon name="link" className="h-4 w-4" />
              Add link
            </button>
            <button type="button" className={buttonOutline} onClick={() => fileInput.current?.click()}>
              <Icon name="paperclip" className="h-4 w-4" />
              Add files
            </button>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => addFiles(e.target.files)}
            />
          </div>
          <p className="text-xs text-ink-subtle">Files can be up to 50 MB each.</p>
        </div>

        <Field label="Notes" htmlFor="task-notes">
          <textarea
            id="task-notes"
            className={`${inputClass} min-h-32 resize-y`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={20000}
            placeholder="Anything to remember"
            rows={5}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {task ? (
            <button type="button" className={buttonDanger} onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" className="h-4 w-4" />
              Delete task
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className={buttonOutline} onClick={goBack} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className={buttonPrimary} disabled={saving}>
              {saving ? 'Saving…' : task ? 'Save changes' : 'Add task'}
            </button>
          </div>
        </div>
      </form>

      {pickerOpen && (
        <LocationPicker
          title="Category and folder"
          folders={folders}
          value={location}
          onClose={() => setPickerOpen(false)}
          onSelect={(loc) => {
            setLocation(loc)
            setPickerOpen(false)
          }}
        />
      )}

      {confirmDelete && task && (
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
          “{task.name}” and its {task.files.length === 1 ? 'file' : 'files'} will be deleted. Focus history is
          kept. This can’t be undone.
        </ConfirmDialog>
      )}
    </>
  )
}
