import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { TaskRow } from '../components/TaskRow'
import { PageHeader, Spinner } from '../components/ui'
import { buttonOutline, buttonPrimary } from '../components/styles'
import { useData } from '../context/DataContext'
import { useNow } from '../context/NowContext'
import { formatLongDate, formatMinutes } from '../lib/format'
import { toDateKey } from '../lib/dates'
import { KEYS, readJSON, writeJSON } from '../lib/storage'
import { buildTodayGroups, completedTasks, type TaskGroup } from '../lib/today'

const COMPLETED_PAGE = 30

/** Remembers which groups are collapsed, on this device. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    readJSON<Record<string, boolean>>(KEYS.collapsed, {}),
  )
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = { ...prev }
      if (next[key]) delete next[key]
      else next[key] = true
      writeJSON(KEYS.collapsed, next)
      return next
    })
  return { collapsed, toggle }
}

function GroupHeader({
  group,
  open,
  onToggle,
  controls,
}: {
  group: TaskGroup
  open: boolean
  onToggle: () => void
  controls: string
}) {
  const isCategory = group.kind === 'category'
  const summary = `${formatMinutes(group.totalMinutes)} total · ${formatMinutes(group.dueThisWeekMinutes)} due this week`
  return (
    <h3 className={isCategory ? 'mt-2' : ''}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-raised/60 ${
          isCategory ? 'text-base font-medium text-ink' : 'text-sm font-medium text-ink-muted'
        }`}
      >
        <Icon
          name="chevronDown"
          className={`h-4 w-4 shrink-0 transition-transform ${open ? '' : '-rotate-90'}`}
        />
        {!isCategory && <Icon name="folder" className="h-4 w-4 shrink-0 text-ink-subtle" />}
        <span className="min-w-0 flex-1 break-words">
          <span className="text-ink">{group.name}</span>
          <span className="text-xs font-normal text-ink-subtle sm:text-sm"> · {summary}</span>
        </span>
        <span className="shrink-0 rounded-full bg-raised px-2 text-xs font-normal text-ink-muted">
          <span className="sr-only">Tasks: </span>
          {group.taskCount}
        </span>
      </button>
    </h3>
  )
}

function Group({
  group,
  collapsed,
  toggle,
}: {
  group: TaskGroup
  collapsed: Record<string, boolean>
  toggle: (key: string) => void
}) {
  const open = !collapsed[group.key]
  const bodyId = `group-${group.key.replace(/[^a-z0-9-]/gi, '-')}`
  return (
    <section
      className={group.kind === 'category' ? 'rounded-2xl bg-surface p-2' : 'ml-3 border-l border-line/70 pl-2'}
    >
      <GroupHeader group={group} open={open} onToggle={() => toggle(group.key)} controls={bodyId} />
      {open && (
        <div id={bodyId}>
          {group.tasks.length > 0 && (
            <ul className="flex flex-col">
              {group.tasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </ul>
          )}
          {group.children.map((child) => (
            <Group key={child.key} group={child} collapsed={collapsed} toggle={toggle} />
          ))}
        </div>
      )}
    </section>
  )
}

export function TodayScreen() {
  const { tasks, folders, status, error, refresh } = useData()
  const now = useNow()
  const { collapsed, toggle } = useCollapsed()
  const [completedOpen, setCompletedOpen] = useState(() => readJSON<boolean>(KEYS.completedOpen, false))
  const [completedLimit, setCompletedLimit] = useState(COMPLETED_PAGE)

  const groups = useMemo(() => buildTodayGroups(tasks, folders, now), [tasks, folders, now])
  const done = useMemo(() => completedTasks(tasks), [tasks])

  const toggleCompleted = () => {
    setCompletedOpen((open) => {
      writeJSON(KEYS.completedOpen, !open)
      return !open
    })
  }

  return (
    <>
      <PageHeader title="Today" />
      <main className="mx-auto max-w-3xl px-3 pb-8 sm:px-4">
        <p className="px-2 pb-3 pt-2 text-sm text-ink-muted">{formatLongDate(toDateKey(now))}</p>

        {status === 'loading' && <Spinner label="Loading your tasks" />}

        {status === 'error' && (
          <div className="rounded-2xl bg-surface p-6 text-center">
            <p className="mb-4 text-ink">Couldn’t load your tasks.</p>
            <p className="mb-4 text-sm text-ink-muted">{error}</p>
            <button type="button" className={buttonPrimary} onClick={() => void refresh()}>
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && groups.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl bg-surface px-6 py-12 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-on-accent-soft">
              <Icon name="check" className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-medium text-ink">
              {done.length ? 'All done — nice work!' : 'Nothing to do yet'}
            </h2>
            <p className="mt-1 max-w-xs text-sm text-ink-muted">
              {done.length
                ? 'Every task is finished. Enjoy the free time, or add something new.'
                : 'Add your first task with the + button below.'}
            </p>
            <Link to="/tasks/new" className={`${buttonPrimary} mt-6`}>
              <Icon name="plus" />
              Add a task
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <Group key={group.key} group={group} collapsed={collapsed} toggle={toggle} />
            ))}
          </div>
        )}

        {status === 'ready' && done.length > 0 && (
          <section className="mt-6 rounded-2xl bg-surface p-2">
            <h2>
              <button
                type="button"
                aria-expanded={completedOpen}
                aria-controls="completed-list"
                onClick={toggleCompleted}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-base font-medium text-ink hover:bg-raised/60"
              >
                <Icon
                  name="chevronDown"
                  className={`h-4 w-4 transition-transform ${completedOpen ? '' : '-rotate-90'}`}
                />
                Completed
                <span className="ml-auto rounded-full bg-raised px-2 text-xs font-normal text-ink-muted">
                  {done.length}
                </span>
              </button>
            </h2>
            {completedOpen && (
              <div id="completed-list">
                <ul className="flex flex-col">
                  {done.slice(0, completedLimit).map((task) => (
                    <TaskRow key={task.id} task={task} />
                  ))}
                </ul>
                {done.length > completedLimit && (
                  <div className="flex justify-center p-2">
                    <button
                      type="button"
                      className={buttonOutline}
                      onClick={() => setCompletedLimit((n) => n + COMPLETED_PAGE)}
                    >
                      Show more
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </>
  )
}
