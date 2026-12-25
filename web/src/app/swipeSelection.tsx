import { Icon } from '../ui'
import type { PointerEvent } from 'react'
import { beginSwipe, SWIPE } from './rowSwipe'
import { inlineDelta } from '../lib/direction'
import { tick } from './motion'

/** Notes, projects and activities have one right action, even at full travel. */
export function swipeSelection(selection?: { shown: boolean; onTick: (range: boolean) => void }) {
  if (!selection || selection.shown) return
  return {
    'data-swipe-enabled': true,
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('input,textarea,[data-grip]')) return
      const row = e.currentTarget
      let armed = false
      beginSwipe(e, {
        selectOnRight: true,
        onLock() {},
        onMove(dx) {
          const ready = dx >= SWIPE.select
          if (ready && !armed) tick()
          armed = ready
          row.style.translate = inlineDelta(Math.min(SWIPE.select, Math.max(dx, 0)), row) + 'px'
          row.toggleAttribute('data-swipe-select', ready)
        },
        onEnd(action) {
          row.style.translate = ''
          row.removeAttribute('data-swipe-select')
          if (action === 'select' || action === 'right') selection.onTick(false)
        },
      })
    },
  }
}

export function SelectionTick({ ticked }: { ticked: boolean }) {
  return <span aria-hidden className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${ticked ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`}>
    {ticked && <Icon name="check" size={12} />}
  </span>
}
