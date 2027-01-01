// The Goals screen's list of open goals, sub-goals nested under their parents (fork:
// goals-sidebar-tree), in the manual order or by date (goal-manual-order). In the manual
// order a row's grip drags it among its siblings, and Alt+Up and Alt+Down move it.
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useMemo, useState } from 'react'
import { inlineKey } from '../../lib/direction'
import { beginDrag } from '../../lib/dnd'
import { moveGoalTo, stepGoal } from '../../lib/goalActions'
import { buildGoalTree, compareGoalDates, toggleCollapsedGoal, useCollapsedGoals, type GoalNode } from '../../lib/goalTree'
import { t } from '../../lib/i18n'
import { compareByPosition } from '../../lib/ordering'
import type { Goal, GoalLink } from '../../lib/types'
import { Button, Icon, Tooltip } from '../../ui'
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
    beginDrag(e.nativeEvent, {
      label: g.title,
      onMove: (target, _x, y) => {
        const key = target?.startsWith(DROP) ? target.slice(DROP.length) : null
        const place = key ? places.get(key) : null
        const el = key ? document.querySelector(`[data-drop-target="${CSS.escape(DROP + key)}"]`) : null
        let next: Drop = null
        if (key && place && el && place.parent === parent && place.id !== g.id) {
          const r = el.getBoundingClientRect()
          next = { key, zone: y - r.top < r.height / 2 ? 'before' : 'after' }
        }
        if (next?.key !== current?.key || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => {
        const place = current && places.get(current.key)
        if (place) act(moveGoalTo(g.id, siblings, current!.zone === 'before' ? { before: place.id } : { after: place.id }))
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
      target?.querySelector<HTMLButtonElement>(':scope > div > button:not([data-fold-goal])')?.focus()
    }
    const key = `${path}/${encodeURIComponent(g.id)}`
    places.set(key, { id: g.id, parent: path, siblings })
    const mark = drop?.key === key ? drop.zone : null
    return (
      <li key={key} data-goal-row={g.id} data-goal-depth={depth || undefined}>
        <div className="group relative flex items-stretch rounded-control hover:bg-hover" onKeyDown={onKeyDown} data-drop-target={byDate ? undefined : DROP + key}>
          {mark && <span aria-hidden="true" className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-control bg-accent ${mark === 'before' ? '-top-px' : '-bottom-px'}`} />}
          {!byDate && (
            <Tooltip label={t('Move {name}', { name: g.title })} shortcut="Alt+Up / Alt+Down">
              <span data-drag-id="goal" data-goal-grip={g.id} aria-hidden="true" className="hover-reveal flex w-4 shrink-0 cursor-grab touch-none items-center justify-center text-faint pointer-coarse:hidden"
                onPointerDown={(e) => { if (e.button === 0) startDrag(e, g, path, siblings) }}>
                <Icon name="grip-vertical" size="xs" />
              </span>
            </Tooltip>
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
