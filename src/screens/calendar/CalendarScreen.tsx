import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { TaskRow } from '../../components/TaskRow'
import { PageHeader, Segmented, Spinner } from '../../components/ui'
import { buttonOutline, buttonTonal, iconButton, PRIORITY_STYLE } from '../../components/styles'
import { useData } from '../../context/DataContext'
import { useNow } from '../../context/NowContext'
import {
  calendarTitle,
  heatLevel,
  isToday,
  monthWeeks,
  shiftAnchor,
  tasksByDay,
  weekDays,
  type CalendarView,
} from '../../lib/calendar'
import { toDateKey } from '../../lib/dates'
import { formatLongDate } from '../../lib/format'
import { effectivePriority } from '../../lib/priority'
import { KEYS, readJSON, writeJSON } from '../../lib/storage'
import type { Task } from '../../lib/types'

const VIEWS = [
  { id: 'week' as const, label: 'Week' },
  { id: 'month' as const, label: 'Month' },
  { id: 'year' as const, label: 'Year' },
]

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function Chip({ task, now, onClick }: { task: Task; now: Date; onClick?: () => void }) {
  const done = Boolean(task.completed_at)
  const style = done ? 'bg-raised text-ink-muted line-through' : PRIORITY_STYLE[effectivePriority(task, now)].chip
  const className = `block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium leading-tight sm:px-1.5 sm:text-xs ${style}`
  if (!onClick) {
    return (
      <span className={className} title={task.name}>
        {task.name}
      </span>
    )
  }
  return (
    <button type="button" className={className} onClick={onClick} title={task.name} aria-label={`Open “${task.name}”${done ? ' (completed)' : ''}`}>
      {task.name}
    </button>
  )
}

function WeekView({ anchor, byDay, now }: { anchor: Date; byDay: Map<string, Task[]>; now: Date }) {
  const navigate = useNavigate()
  const days = weekDays(anchor)
  return (
    <div className="grid grid-cols-7 border-t border-line/60">
      {days.map((day, i) => {
        const key = toDateKey(day)
        const today = isToday(day, now)
        const list = byDay.get(key) ?? []
        return (
          <div key={key} className={`flex min-h-[60dvh] flex-col ${i > 0 ? 'border-l border-line/60' : ''}`}>
            <div className="flex flex-col items-center gap-1 py-2" aria-label={formatLongDate(key)}>
              <span className={`text-[11px] font-medium ${today ? 'text-accent' : 'text-ink-muted'}`} aria-hidden="true">
                {WEEKDAY_LETTERS[day.getDay()]}
              </span>
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 items-center justify-center rounded-full text-lg sm:h-10 sm:w-10 sm:text-xl ${
                  today ? 'bg-accent font-medium text-on-accent' : 'text-ink'
                }`}
              >
                {day.getDate()}
              </span>
            </div>
            <ul className="flex flex-col gap-1 px-0.5 pb-2 sm:px-1" aria-label={`${formatLongDate(key)}: ${list.length} tasks`}>
              {list.map((task) => (
                <li key={task.id}>
                  <Chip task={task} now={now} onClick={() => navigate(`/tasks/${task.id}`)} />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

function MonthView({
  anchor,
  byDay,
  now,
  onPickDay,
}: {
  anchor: Date
  byDay: Map<string, Task[]>
  now: Date
  onPickDay: (key: string) => void
}) {
  const weeks = monthWeeks(anchor)
  return (
    <div className="border-t border-line/60">
      <div className="grid grid-cols-7" aria-hidden="true">
        {WEEKDAY_LETTERS.map((letter, i) => (
          <div key={i} className="py-1.5 text-center text-[11px] font-medium text-ink-muted">
            {letter}
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={toDateKey(week[0])} className="grid grid-cols-7 border-t border-line/60">
          {week.map((day, i) => {
            const key = toDateKey(day)
            const list = byDay.get(key) ?? []
            const inMonth = day.getMonth() === anchor.getMonth()
            const today = isToday(day, now)
            return (
              <button
                key={key}
                type="button"
                onClick={() => onPickDay(key)}
                aria-label={`${formatLongDate(key)}: ${list.length} ${list.length === 1 ? 'task' : 'tasks'}`}
                className={`flex min-h-24 flex-col items-stretch gap-0.5 p-0.5 text-left hover:bg-raised/50 sm:min-h-28 sm:p-1 ${
                  i > 0 ? 'border-l border-line/60' : ''
                }`}
              >
                <span className="flex justify-center">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                      today ? 'bg-accent font-medium text-on-accent' : inMonth ? 'text-ink' : 'text-ink-subtle'
                    }`}
                  >
                    {day.getDate()}
                  </span>
                </span>
                {list.slice(0, 3).map((task) => (
                  <Chip key={task.id} task={task} now={now} />
                ))}
                {list.length > 3 && (
                  <span className="px-1 text-[11px] font-medium text-ink-muted">+{list.length - 3} more</span>
                )}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function YearView({
  anchor,
  byDay,
  now,
  onPickMonth,
}: {
  anchor: Date
  byDay: Map<string, Task[]>
  now: Date
  onPickMonth: (month: Date) => void
}) {
  const year = anchor.getFullYear()
  const shades = ['', 'bg-accent/30', 'bg-accent/55', 'bg-accent/80 text-on-accent', 'bg-accent text-on-accent']
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 border-t border-line/60 px-2 pt-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, m) => {
        const month = new Date(year, m, 1)
        const weeks = monthWeeks(month)
        const total = weeks
          .flat()
          .filter((d) => d.getMonth() === m)
          .reduce((sum, d) => sum + (byDay.get(toDateKey(d))?.length ?? 0), 0)
        return (
          <button
            key={m}
            type="button"
            onClick={() => onPickMonth(month)}
            className="flex flex-col justify-start rounded-xl p-1.5 text-left hover:bg-raised/60"
            aria-label={`${month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}: ${total} ${
              total === 1 ? 'task' : 'tasks'
            }. Open month`}
          >
            <span
              className={`mb-1 block px-1 text-sm font-medium ${
                now.getFullYear() === year && now.getMonth() === m ? 'text-accent' : 'text-ink'
              }`}
            >
              {month.toLocaleDateString(undefined, { month: 'long' })}
            </span>
            <span className="grid grid-cols-7 gap-0.5" aria-hidden="true">
              {WEEKDAY_LETTERS.map((l, i) => (
                <span key={i} className="text-center text-[9px] text-ink-subtle">
                  {l}
                </span>
              ))}
              {weeks.flat().map((day) => {
                const key = toDateKey(day)
                if (day.getMonth() !== m) return <span key={key} />
                const level = heatLevel(byDay.get(key)?.length ?? 0)
                const today = isToday(day, now)
                return (
                  <span
                    key={key}
                    className={`flex aspect-square items-center justify-center rounded-sm text-[9px] sm:text-[10px] ${
                      shades[level]
                    } ${level < 3 ? 'text-ink-muted' : ''} ${today ? 'ring-1 ring-accent' : ''}`}
                  >
                    {day.getDate()}
                  </span>
                )
              })}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function CalendarScreen() {
  const now = useNow()
  const { tasks, status } = useData()
  const [view, setViewState] = useState<CalendarView>(() => {
    const saved = readJSON<string>(KEYS.calendarView, 'week')
    return saved === 'month' || saved === 'year' ? saved : 'week'
  })
  const [anchor, setAnchor] = useState(() => new Date(now))
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const byDay = useMemo(() => tasksByDay(tasks, now), [tasks, now])

  const setView = (next: CalendarView) => {
    setViewState(next)
    writeJSON(KEYS.calendarView, next)
  }
  const move = (direction: -1 | 1) => setAnchor((a) => shiftAnchor(view, a, direction))

  const title = calendarTitle(view, anchor)

  return (
    <>
      <PageHeader
        title={<span aria-live="polite">{title}</span>}
        actions={
          <div className="flex items-center">
            <button type="button" className={`${buttonOutline} mr-1 min-h-9 px-3`} onClick={() => setAnchor(new Date())}>
              Today
            </button>
            <button type="button" className={iconButton} onClick={() => move(-1)} aria-label={`Previous ${view}`}>
              <Icon name="chevronLeft" />
            </button>
            <button type="button" className={iconButton} onClick={() => move(1)} aria-label={`Next ${view}`}>
              <Icon name="chevronRight" />
            </button>
          </div>
        }
      >
        <div className="mx-auto max-w-5xl px-3 pb-2">
          <Segmented label="Calendar view" value={view} options={VIEWS} onChange={setView} />
        </div>
      </PageHeader>
      <main
        className="mx-auto max-w-5xl pb-8"
        onTouchStart={(e) => {
          const t = e.touches[0]
          touch.current = { x: t.clientX, y: t.clientY }
        }}
        onTouchEnd={(e) => {
          const start = touch.current
          touch.current = null
          if (!start) return
          const t = e.changedTouches[0]
          const dx = t.clientX - start.x
          const dy = t.clientY - start.y
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1)
        }}
      >
        {status === 'loading' ? (
          <Spinner label="Loading calendar" />
        ) : view === 'week' ? (
          <WeekView anchor={anchor} byDay={byDay} now={now} />
        ) : view === 'month' ? (
          <MonthView anchor={anchor} byDay={byDay} now={now} onPickDay={setPickedDay} />
        ) : (
          <YearView
            anchor={anchor}
            byDay={byDay}
            now={now}
            onPickMonth={(month) => {
              setAnchor(month)
              setView('month')
            }}
          />
        )}
        <p className="px-4 pt-3 text-xs text-ink-subtle">
          Tasks without a date show on today until you complete them, then stay on the day you finished. Swipe left or
          right to move.
        </p>
      </main>

      {pickedDay && (
        <Modal title={formatLongDate(pickedDay)} onClose={() => setPickedDay(null)} wide>
          {(byDay.get(pickedDay) ?? []).length === 0 ? (
            <p className="py-4 text-ink-muted">Nothing on this day.</p>
          ) : (
            <ul className="-mx-2 flex flex-col">
              {(byDay.get(pickedDay) ?? []).map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </ul>
          )}
          <div className="pt-3">
            <Link to={`/tasks/new?due=${pickedDay}`} className={buttonTonal}>
              <Icon name="plus" className="h-4 w-4" />
              Add a task on this day
            </Link>
          </div>
        </Modal>
      )}
    </>
  )
}
