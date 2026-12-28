// A day's mark, the same on the phone's rows and the desktop's week board (OpenSpec
// changes habits-complete D1 and habits-board D2), in the habit's hue (data-hue on an ancestor).
import type { CSSProperties } from 'react'
import type { DayState } from '../../lib/habits'
import { Icon } from '../../ui'

/** A day's mark (habits-complete D1, habits-board D2): kept fills it, the tiny version half, an amount its share, skipped a dash, missed a dashed edge, a rest day faint. */
export function DayMark({ state, later, share, size = 'md' }: { state: DayState; later: boolean; share?: number; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  // `sm` is a task row's completion circle (20 px), for a habit drawn among tasks (fork: today-timeline-polish).
  // `xl` is today's ring on a habit's card (fork: habits-cards).
  const base = `flex ${size === 'xl' ? 'h-10 w-10 border-2' : size === 'lg' ? 'h-8 w-8 border-2' : size === 'sm' ? 'h-5 w-5 border-2' : 'h-7 w-7 border-2'} items-center justify-center rounded-full transition-[color,background-color,border-color,--share] duration-(--duration-moment)`
  // A failed day shows its cross whatever share was logged (habit-failed).
  if (share !== undefined && share < 1 && state !== 'done' && state !== 'failed') {
    // index.css draws the share as a conic gradient and sweeps it when it changes (habit-mark-sweep).
    const style = { '--share': `${Math.round(share * 360)}deg` } as CSSProperties
    return <span aria-hidden data-ring="partial" className={`${base} border-hue-solid`} style={style} />
  }
  switch (state) {
    // A mark that showed a share keeps its wedge layer (same element as the partial mark) and sweeps it to a full turn; the layer is the solid fill then.
    case 'done': return <span aria-hidden data-ring="done" className={`${base} border-hue-solid ${share === undefined ? 'bg-hue-solid ' : ''}text-surface`} style={share === undefined ? undefined : ({ '--share': '360deg', backgroundImage: 'conic-gradient(var(--hue-solid) var(--share), transparent 0)' } as CSSProperties)}><Icon name="check" size={size === 'xl' ? 'md' : size === 'lg' ? 'sm' : 'xs'} /></span>
    case 'tiny': return <span aria-hidden data-ring="tiny" className={`${base} border-hue-solid bg-[linear-gradient(90deg,var(--hue-solid)_50%,transparent_50%)]`} />
    case 'skipped': return <span aria-hidden data-ring="skipped" className={`${base} border-input text-muted`}><Icon name="minus" size={size === 'xl' ? 'md' : size === 'lg' ? 'sm' : 'xs'} /></span>
    // Failed (habit-failed D5): a bold cross in the danger tone.
    // Larger than a skip's minus and on a faint red fill, so it reads apart from a skip without its colour.
    case 'failed': return <span aria-hidden data-ring="failed" className={`${base} border-danger bg-danger-soft text-danger`}><Icon name="x" size={size === 'xl' ? 'lg' : size === 'lg' ? 'md' : 'sm'} /></span>
    case 'slipped': return <span aria-hidden data-ring="slipped" className={`${base} border-strong bg-sunken text-muted`}><Icon name="x" size={size === 'lg' ? 'sm' : 'xs'} /></span>
    case 'missed': return <span aria-hidden data-ring="missed" className={`${base} border-dashed border-strong`} />
    case 'rest': return <span aria-hidden data-ring="rest" className={`${base} border-default`} />
    default: return <span aria-hidden data-ring={later ? 'later' : 'due'} className={`${base} border-hue-solid ${later ? 'border-dashed' : ''}`} />
  }
}

