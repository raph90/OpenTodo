// The Goals screen's list of open goals, sub-goals nested under their parents (fork:
// goals-sidebar-tree), in the manual order or by date (goal-manual-order). In the manual
// order a row's handle drags it among its siblings, a click on it offers Move up and Move
// down, and Alt+Up and Alt+Down move it.
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useMemo, useState } from 'react'
import { inlineKey } from '../../lib/direction'
import { beginDrag, dropTargetAt } from '../../lib/dnd'
import { moveGoalTo, stepGoal } from '../../lib/goalActions'
import { buildGoalTree, compareGoalDates, toggleCollapsedGoal, useCollapsedGoals, type GoalNode } from '../../lib/goalTree'
import { t } from '../../lib/i18n'
import { compareByPosition } from '../../lib/ordering'
import type { Goal, GoalLink } from '../../lib/types'
import { Button, Icon, MoveHandle } from '../../ui'
import { act } from '../actionError'
import { MAX_INDENT } from '../TaskRow'

const PAGE = 200
const DROP = 'goal-row:'

/** Where a dragged goal would land: before or after a sibling's row (its rendered path). */
type Drop = { key: string; zone: 'before' | 'after' } | null

export function GoalTreeList({ goals, links, renderGoal, byDate = false }: {
  goals: readonly Goal[]; links: readonly GoalLink[]
  renderGoal: (goal: Goal, depth: number) => ReactNode
  /** Soonest target date first; off, the manual order, which the rows can change. */
  byDate?: boolean
}) {
  const { roots } = useMemo(() => buildGoalTree(goals, links, undefined, byDate ? compareGoalDates : compareByPosition), [goals, links, byDate])
  const folded = useCollapsedGoals()
  const [limit, setLimit] = useState(PAGE)
  const [drop, setDrop] = useState<Drop>(null)
  if (!folded || !roots.length) return null
  const folds = roots.some((n) => n.children.length > 0)
  // Each rendered row's goal and its siblings, by path: a drag lands among its own siblings only.
  const places = new Map<string, { id: string; parent: string; siblings: string[] }>()
  const startDrag = (e: ReactPointerEvent, g: Goal, parent: string, siblings: string[]) => {
    let current: Drop = null
    // The sibling row under the pointer and which half of it: hover and release read the same.
    const resolve = (target: string | null, y: number): Drop => {
      const key = target?.startsWith(DROP) ? target.slice(DROP.length) : null
      const place = key ? places.get(key) : null
      const el = key ? document.querySelector(`[data-drop-target="${CSS.escape(DROP + key)}"]`) : null
      if (!key || !place || !el || place.parent !== parent || place.id === g.id) return null
      const r = el.getBoundingClientRect()
      return { key, zone: y - r.top < r.height / 2 ? 'before' : 'after' }
    }
    beginDrag(e.nativeEvent, {
      label: g.title,
      // A handle never scrolls: a finger that moves drags at once, a tap opens Move up and down.
      grip: true,
      onMove: (target, _x, y) => {
        const next = resolve(target, y)
        if (next?.key !== current?.key || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      // Only the row under the release: beginDrag falls back to the last hovered one.
      onDrop: (_target, x, y) => {
        const at = resolve(dropTargetAt(x, y), y)
        const place = at && places.get(at.key)
        if (at && place) act(moveGoalTo(g.id, siblings, at.zone === 'before' ? { before: place.id } : { after: place.id }))
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  // Bound paths, not unique goals: a shared descendant can occur on many branches.
  let remaining = limit
  let more = false
  const rows = (nodes: GoalNode[], depth: number, path: string) => {
    const items: ReactNode[] = []
    const siblings = nodes.map((n) => n.item.id)
    for (const node of nodes) {
      if (!remaining) {
        more = true
        break
      }
      remaining--
      items.push(row(node, depth, path, siblings))
    }
    return items
  }
  const row = ({ item: g, children }: GoalNode, depth: number, path: string, siblings: string[]): ReactNode => {
    const has = children.length > 0
    const open = has && !folded.has(g.id)
    const toggle = () => { void toggleCollapsedGoal(g.id, open) }
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      if (!byDate && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()
        e.stopPropagation()
        act(stepGoal(g.id, siblings, e.key === 'ArrowUp' ? -1 : 1))
        return
      }
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      const key = inlineKey(e)
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
      e.preventDefault()
      e.stopPropagation()
      const left = key === 'ArrowLeft'
      if (has && left === open) {
        toggle()
        return
      }
      // Navigate within this occurrence, not the first matching goal in the document.
      const li = e.currentTarget.parentElement!
      const target = left ? li.parentElement?.closest('li[data-goal-row]') : li.querySelector('li[data-goal-row]')
      target?.querySelector<HTMLButtonElement>(':scope > div > button:not([data-fold-goal]):not([data-move-handle])')?.focus()
    }
    const key = `${path}/${encodeURIComponent(g.id)}`
    places.set(key, { id: g.id, parent: path, siblings })
    const mark = drop?.key === key ? drop.zone : null
    return (
      <li key={key} data-goal-row={g.id} data-goal-depth={depth || undefined}>
        <div className="group relative flex items-stretch rounded-control hover:bg-hover" onKeyDown={onKeyDown} data-drop-target={byDate ? undefined : DROP + key}>
          {mark && <span aria-hidden="true" className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-control bg-accent ${mark === 'before' ? '-top-px' : '-bottom-px'}`} />}
          {!byDate && (
            <MoveHandle label={t('Move {name}', { name: g.title })} first={siblings[0] === g.id} last={siblings[siblings.length - 1] === g.id}
              onMove={(by) => act(stepGoal(g.id, siblings, by))} onPointerDown={(e) => { if (e.button === 0) startDrag(e, g, path, siblings) }}
              className="hover-reveal self-center text-faint" data-drag-id="goal" data-goal-grip={g.id} />
          )}
          {has
            ? (
                <button type="button" className="flex w-8 shrink-0 items-center justify-center rounded-control text-muted hover:text-strong pointer-coarse:w-11"
                  aria-label={t('Subgoals of {name}', { name: g.title })} aria-expanded={open} data-fold-goal={g.id} onClick={toggle}>
                  <Icon name={open ? 'chevron-down' : 'chevron-right'} className="rtl:-scale-x-100" size="sm" />
                </button>
              )
            : folds && <span aria-hidden className="w-8 shrink-0 pointer-coarse:w-11" data-goal-fold-slot />}
          {renderGoal(g, depth)}
        </div>
        {open && <ul className={depth < MAX_INDENT ? 'ms-6' : ''} data-subgoals={g.id}>{rows(children, depth + 1, key)}</ul>}
      </li>
    )
  }
  return (
    <ul className="@container/goals mb-6" data-goals-list data-goals-order={byDate ? 'date' : 'manual'}>
      {rows(roots, 0, '')}
      {more && <li><Button size="sm" variant="ghost" onClick={() => setLimit(limit + PAGE)}>{t('Show more')}</Button></li>}
    </ul>
  )
}
