import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Icon, type IconName } from './Icon'
import { iconButton } from './styles'

/** Top bar of a screen. Leaves room for the iPhone status bar / notch. */
export function PageHeader({
  title,
  back,
  backLabel = 'Back',
  backIcon = 'back',
  actions,
  children,
}: {
  title: ReactNode
  /** true = go back in history, a path = go there, a function = call it */
  back?: boolean | string | (() => void)
  backLabel?: string
  backIcon?: IconName
  actions?: ReactNode
  children?: ReactNode
}) {
  const navigate = useNavigate()
  const goBack = () => {
    if (typeof back === 'function') back()
    else if (typeof back === 'string') navigate(back)
    else {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) navigate(-1)
      else navigate('/today', { replace: true })
    }
  }
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/95 pt-safe backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-3xl items-center gap-1 px-2 sm:px-4">
        {back && (
          <button type="button" className={iconButton} aria-label={backLabel} onClick={goBack}>
            <Icon name={backIcon} />
          </button>
        )}
        <h1 className={`min-w-0 flex-1 truncate text-[22px] font-normal text-ink ${back ? '' : 'pl-2'}`}>
          {title}
        </h1>
        {actions}
      </div>
      {children}
    </header>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 p-8 text-ink-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      <span>{label}…</span>
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  id?: string
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors ${
        checked ? 'border-accent bg-accent' : 'border-ink-subtle bg-raised'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform ${
          checked ? 'translate-x-7 bg-on-accent' : 'translate-x-1.5 bg-ink-subtle'
        }`}
      />
    </button>
  )
}

/** A row of mutually exclusive buttons (like a radio group). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T
  options: ReadonlyArray<{ id: T; label: string; className?: string }>
  onChange: (value: T) => void
  label: string
  disabled?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full border border-line p-0.5">
      {options.map((option) => {
        const selected = option.id === value
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={`min-h-10 flex-1 rounded-full px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
              selected
                ? (option.className ?? 'bg-accent-soft text-on-accent-soft')
                : 'text-ink-muted hover:bg-raised disabled:hover:bg-transparent'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-1 pb-2 pt-6 text-sm font-medium text-accent">{children}</h2>
}
