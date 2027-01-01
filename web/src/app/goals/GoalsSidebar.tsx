import { type KeyboardEvent, type ReactNode, useMemo, useState } from 'react'
import { inlineKey } from '../../lib/direction'
import { buildGoalTree, toggleCollapsedGoal, useCollapsedGoals, type GoalNode } from '../../lib/goalTree'
import { t } from '../../lib/i18n'
import { useGoalLinkRows, useGoalRows } from '../../lib/localData'
import type { Goal, GoalLink } from '../../lib/types'
import { Button, Icon, SidebarItem } from '../../ui'
import { navigateFromSidebar, type Route } from '../router'
import { MAX_INDENT } from '../TaskRow'
import { GoalTitle } from './GoalTitle'
import { useGoalsTab } from './goalsTabs'

export default function GoalsSidebar({ route, onClose }: { route: Extract<Route, { view: 'goals' }>; onClose?: () => void }) {
  const tab = useGoalsTab(route.tab ?? route.entryTab)
  if (!route.id && (tab !== 'goals' || route.measure || route.stat)) return null
  return <SidebarRows selected={route.id} onClose={onClose} />
}

function SidebarRows({ selected, onClose }: { selected?: string; onClose?: () => void }) {
  const goals = useGoalRows()
  const links = useGoalLinkRows()
  return (
    <GoalTreeList goals={goals} links={links} selected={selected} renderGoal={(g, depth) => (
      <SidebarItem label={<GoalTitle goal={g} />} data-space-goal={g.id} depth={depth} active={selected === g.id}
        onClick={() => { onClose?.(); navigateFromSidebar({ view: 'goals', id: g.id }) }} />
    )} />
  )
}

const PAGE = 200

export function GoalTreeList({ goals, links, selected, renderGoal, sidebar = true }: {
  goals: readonly Goal[]; links: readonly GoalLink[]; selected?: string
  renderGoal: (goal: Goal, depth: number) => ReactNode; sidebar?: boolean
}) {
  const { roots, revealed } = useMemo(() => buildGoalTree(goals, links, selected), [goals, links, selected])
  const folded = useCollapsedGoals()
  const [limit, setLimit] = useState(PAGE)
  const [manual, setManual] = useState(() => ({ selected, ids: new Set<string>() }))
  if (manual.selected !== selected) setManual({ selected, ids: new Set() })
  if (!folded || !roots.length) return null
  const folds = roots.some((n) => n.children.length > 0)
  // Bound paths, not unique goals: a shared descendant can occur on many branches.
  let remaining = limit
  let more = false
  const rows = (nodes: GoalNode[], depth: number, path: string) => {
    const items: ReactNode[] = []
    for (const node of nodes) {
      if (!remaining) {
        more = true
        break
      }
      remaining--
      items.push(row(node, depth, path))
    }
    return items
  }
  const row = ({ item: g, children }: GoalNode, depth: number, path: string): ReactNode => {
    const has = children.length > 0
    const open = has && (!folded.has(g.id) || (revealed.has(g.id) && !manual.ids.has(g.id)))
    const toggle = () => {
      // A deliberate fold overrides the reveal until the next navigation.
      if (revealed.has(g.id)) setManual((prev) => ({ selected, ids: new Set(prev.ids).add(g.id) }))
      if (folded.has(g.id) !== open) void toggleCollapsedGoal(g.id, open)
    }
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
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
    return (
      <li key={key} data-goal-row={g.id} data-goal-depth={depth || undefined}>
        <div className="group flex items-stretch rounded-control hover:bg-hover" onKeyDown={onKeyDown}>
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
    <ul className={sidebar ? undefined : '@container/goals mb-6'} data-goals-list={!sidebar || undefined} aria-label={sidebar ? t('Goals') : undefined}>
      {rows(roots, 0, '')}
      {more && <li><Button size="sm" variant="ghost" onClick={() => setLimit(limit + PAGE)}>{t('Show more')}</Button></li>}
    </ul>
  )
}
