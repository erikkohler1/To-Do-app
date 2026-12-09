import type { Priority } from '../lib/types'

/** Tailwind classes per priority (written out in full so Tailwind can find them). */
export const PRIORITY_STYLE: Record<Priority, { chip: string; text: string; bar: string; border: string }> = {
  high: { chip: 'bg-high-chip text-on-high-chip', text: 'text-high', bar: 'bg-high', border: 'border-high' },
  medium: {
    chip: 'bg-medium-chip text-on-medium-chip',
    text: 'text-medium',
    bar: 'bg-medium',
    border: 'border-medium',
  },
  low: { chip: 'bg-low-chip text-on-low-chip', text: 'text-low', bar: 'bg-low', border: 'border-low' },
}

export const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 min-h-11 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
export const buttonPrimary = `${buttonBase} bg-accent text-on-accent hover:brightness-110`
export const buttonTonal = `${buttonBase} bg-accent-soft text-on-accent-soft hover:brightness-110`
export const buttonOutline = `${buttonBase} border border-line text-ink hover:bg-raised`
export const buttonText = `${buttonBase} px-3 text-accent hover:bg-accent/10`
export const buttonDanger = `${buttonBase} bg-high-chip text-on-high-chip hover:brightness-110`
export const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-raised hover:text-ink transition-colors disabled:opacity-40'
export const inputClass =
  'w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-base text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent'
