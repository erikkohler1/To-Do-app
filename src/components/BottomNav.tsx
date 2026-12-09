import { Link, NavLink } from 'react-router'
import { Icon, type IconName } from './Icon'

function Tab({ to, label, icon }: { to: string; label: string; icon: IconName }) {
  return (
    <NavLink
      to={to}
      className="group flex flex-1 flex-col items-center justify-center gap-1 pb-1 pt-2 text-xs font-medium text-ink-muted aria-[current=page]:text-ink"
    >
      <span className="flex h-8 w-16 items-center justify-center rounded-full transition-colors group-hover:bg-raised group-aria-[current=page]:bg-accent-soft group-aria-[current=page]:text-on-accent-soft">
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      {label}
    </NavLink>
  )
}

/** Today · Focus · (+) · Calendar · Settings */
export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-surface pb-safe pl-safe pr-safe"
    >
      <div className="mx-auto flex h-[72px] max-w-3xl items-stretch">
        <Tab to="/today" label="Today" icon="today" />
        <Tab to="/focus" label="Focus" icon="focus" />
        <div className="flex flex-1 items-start justify-center">
          <Link
            to="/tasks/new"
            aria-label="Add task"
            className="-mt-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg shadow-black/40 ring-4 ring-canvas transition-transform hover:scale-105 active:scale-95"
          >
            <Icon name="plus" className="h-8 w-8" />
          </Link>
        </div>
        <Tab to="/calendar" label="Calendar" icon="calendar" />
        <Tab to="/settings" label="Settings" icon="settings" />
      </div>
    </nav>
  )
}
