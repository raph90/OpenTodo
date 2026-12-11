// A day's mark, the same on the phone's rows and the desktop's week board (OpenSpec
// changes habits-complete D1 and habits-board D2), in the habit's hue (data-hue on an ancestor).
import type { CSSProperties } from 'react'
import type { DayState } from '../../lib/habits'
import { Icon } from '../../ui'

/** The wedge as the registered `--share` angle (index.css), so a change of share transitions instead of jumping. */
const sweep = (deg: number) => ({ '--share': `${deg}deg`, backgroundImage: 'conic-gradient(var(--hue-solid) var(--share), transparent 0)' }) as CSSProperties

/** A day's mark (habits-complete D1, habits-board D2): kept fills it, the tiny version half, an amount its share, skipped a dash, missed a dashed edge, a rest day faint. */
export function DayMark({ state, later, share, size = 'md' }: { state: DayState; later: boolean; share?: number; size?: 'sm' | 'md' | 'lg' }) {
  // `sm` is a task row's completion circle (20 px), for a habit drawn among tasks (fork: today-timeline-polish).
  const base = `flex ${size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} items-center justify-center rounded-full border-2 transition-[color,background-color,border-color,--share] duration-(--duration-moment)`
  if (share !== undefined && share < 1 && state !== 'done') {
    return <span aria-hidden data-ring="partial" className={`${base} border-hue-solid`} style={sweep(Math.round(share * 360))} />
  }
  switch (state) {
    // A mark that showed a share keeps its wedge layer (same element as the partial mark) and sweeps it to a full turn; the layer is the solid fill then.
    case 'done': return <span aria-hidden data-ring="done" className={`${base} border-hue-solid ${share === undefined ? 'bg-hue-solid ' : ''}text-surface`} style={share === undefined ? undefined : sweep(360)}><Icon name="check" size={size === 'lg' ? 'sm' : 'xs'} /></span>
    case 'tiny': return <span aria-hidden data-ring="tiny" className={`${base} border-hue-solid bg-[linear-gradient(90deg,var(--hue-solid)_50%,transparent_50%)]`} />
    case 'skipped': return <span aria-hidden data-ring="skipped" className={`${base} border-input text-muted`}><Icon name="minus" size={size === 'lg' ? 'sm' : 'xs'} /></span>
    case 'missed': return <span aria-hidden data-ring="missed" className={`${base} border-dashed border-strong`} />
    case 'rest': return <span aria-hidden data-ring="rest" className={`${base} border-default`} />
    default: return <span aria-hidden data-ring={later ? 'later' : 'due'} className={`${base} border-hue-solid ${later ? 'border-dashed' : ''}`} />
  }
}

