// Dragging the sidebar's rows and groups to a new place (OpenSpec change sidebar-reorder, D2, D3):
// one hook over lib/dnd's beginDrag, as the labels' drag is. With a mouse a drag lifts once the
// pointer moves; on touch once the finger has held still, so a tap still opens and a hold
// released without moving still opens the row's menu.
import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { SidebarGroupId } from '../lib/appearance'
import { beginDrag } from '../lib/dnd'
import { t } from '../lib/i18n'
import { prefersReducedMotion } from './motion'
import { act } from './actionError'
import { dragFeedback } from './listDrop'

export type SortPlacement = { before: string } | { after: string }
export type SortDrop = { id: string; zone: 'before' | 'after' } | null

/** The drop key a sortable row carries (`data-drop-target`). */
export const sortKey = (kind: string, id: string) => `${kind}:${id}`

/** Nudges the sidebar's scroller while a drag is near its top or bottom edge. */
function autoScroll(y: number) {
  const el = document.querySelector('[data-sidebar-scroll]')
  if (!el) return
  const r = el.getBoundingClientRect()
  if (y < r.top + 32) el.scrollBy(0, -12)
  else if (y > r.bottom - 32) el.scrollBy(0, 12)
}

/**
 * A sortable list of the sidebar: `start` from a row's onPointerDown, `drop` says where the
 * dragged item would go. A row is found by its `data-drop-target` (`sortKey(kind, id)`); a group,
 * whose rows carry targets of their own, by `data-sidebar-sort-group` under the pointer.
 */
export function useSidebarSort(kind: string, onMove: (id: string, placement: SortPlacement) => Promise<unknown> | void) {
  const [drop, setDrop] = useState<SortDrop>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const find = (target: string | null, x: number, y: number): Element | null => {
    if (kind === 'group') return document.elementFromPoint(x, y)?.closest('[data-sidebar-sort-group]') ?? null
    return target?.startsWith(`${kind}:`) ? document.querySelector(`[data-drop-target="${CSS.escape(target)}"]`) : null
  }
  const idOf = (el: Element) => (kind === 'group' ? el.getAttribute('data-sidebar-sort-group') : el.getAttribute('data-drop-target')?.slice(kind.length + 1)) ?? null
  function start(e: ReactPointerEvent, id: string, label: string) {
    let current: SortDrop = null
    const commit = (at: SortDrop) => { if (at) act(Promise.resolve(onMove(id, at.zone === 'before' ? { before: at.id } : { after: at.id }))) }
    beginDrag(e, {
      label,
      onStart: () => setDragging(id),
      onMove: (target, x, y) => {
        autoScroll(y)
        const el = find(target, x, y)
        const other = el ? idOf(el) : null
        const r = el?.getBoundingClientRect()
        const next: SortDrop = other && other !== id && r ? { id: other, zone: r.height > 0 && y - r.top < r.height / 2 ? 'before' : 'after' } : null
        if (next?.id !== current?.id || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => commit(current),
      // A group is found under the pointer, not by a drop target: its release is a miss to beginDrag.
      onMiss: () => commit(current),
      onEnd: () => { current = null; setDrop(null); setDragging(null) },
    })
  }
  return { drop, dragging, start }
}

/** The line where a dragged row or group will go; its parent is `relative`. */
export function SortLine({ drop, id }: { drop: SortDrop; id: string }) {
  if (drop?.id !== id) return null
  return <span aria-hidden="true" data-sort-line={drop.zone} className={`${dragFeedback(prefersReducedMotion()).line} z-raised ${drop.zone === 'before' ? '-top-px' : '-bottom-px'}`} />
}

const GROUP_NAME: Record<SidebarGroupId, () => string> = {
  primary: () => t('Primary'), more: () => t('More'), favourites: () => t('Favourites'), projects: () => t('Projects'), labels: () => t('Labels'), views: () => t('Views'),
}
/** A sidebar section's name, as its header shows it. */
export const sidebarGroupName = (id: SidebarGroupId): string => GROUP_NAME[id]()

/** The class a row or group takes while it is dragged. */
export const SORT_GHOST = ' opacity-60' // tone-lint-allow: the dragged row's ghost
