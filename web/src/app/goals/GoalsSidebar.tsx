// The sidebar's Goals space (OpenSpec change goals): lists open goals with
// their progress percentage; lazy-loaded like HabitsSidebar. Subgoals nest under
// their goal and goals fold (fork: goals-sidebar-tree), as the projects do.
import { type KeyboardEvent, useMemo, useState } from 'react'
import { inlineKey } from '../../lib/direction'
import { buildGoalTree, toggleCollapsedGoal, useCollapsedGoals, type GoalNode } from '../../lib/goalTree'
import { t } from '../../lib/i18n'
import { flattenTree } from '../../lib/tree'
import { Icon, SidebarGroup, SidebarGroupAction, SidebarItem } from '../../ui'
import { navigate, type Route } from '../router'
import { MAX_INDENT } from '../TaskRow'
import { useToday } from '../useViews'
import { GoalForm } from './GoalForm'
import { useGoalsModel } from './useGoalsModel'

const INDENT_REM = 1
const EMPTY = new Set<string>()

const focusRow = (id: string | null) => {
  if (id) document.querySelector<HTMLElement>(`[data-space-goal="${id}"]`)?.focus()
}

export function GoalsSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const openId = route.view === 'goals' ? route.id : undefined
  const folded = useCollapsedGoals() ?? EMPTY
  const [creating, setCreating] = useState(false)
  const tree = useMemo(() => buildGoalTree(model.open), [model.open])
  const rows = useMemo(() => flattenTree(tree.roots, (id) => folded.has(id)), [tree, folded])

  /** Left folds (or climbs to the parent), Right unfolds (or descends to the first subgoal), as on project rows. */
  function onRowKey(e: KeyboardEvent<HTMLButtonElement>, n: GoalNode) {
    const k = inlineKey(e)
    if (k !== 'ArrowLeft' && k !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    const has = n.children.length > 0
    if (k === 'ArrowLeft') {
      if (has && !folded.has(n.id)) void toggleCollapsedGoal(n.id, true)
      else focusRow(n.parent)
    } else if (has && folded.has(n.id)) void toggleCollapsedGoal(n.id, false)
    else if (has) focusRow(n.children[0].id)
  }

  return (
    <div data-sidebar-goals>
      {/* The heading stays with no goal open, for its New goal (fork: goals-sidebar-add). */}
      <SidebarGroup title={t('Active goals')} collapsed={collapsed} testId="sidebar-goals-active"
        actions={<SidebarGroupAction onClick={() => setCreating(true)} aria-label={t('New goal')} data-sidebar-new-goal><Icon name="plus" size="xs" /></SidebarGroupAction>}>
          <ul role="tree">
            {rows.map((n) => {
              const g = n.item
              const ev = model.evaluate(g, 'whole')
              const pct = `${Math.round(ev.progress * 100)}%`
              const has = n.children.length > 0
              const isFolded = folded.has(n.id)
              const title = g.title || t('Untitled')
              const levels = collapsed ? 0 : Math.min(n.depth, MAX_INDENT)
              return (
                <li key={n.id} role="treeitem" aria-level={n.depth + 1} aria-expanded={has ? !isFolded : undefined}
                  className="relative mb-0.5 flex items-center rounded-control" style={{ paddingInlineStart: collapsed ? 0 : `${levels * INDENT_REM}rem` }}>
                  {!collapsed && (
                    <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
                      {has && (
                        <button type="button" tabIndex={-1} aria-label={isFolded ? t('Expand {name}', { name: title }) : t('Collapse {name}', { name: title })}
                          onClick={() => void toggleCollapsedGoal(n.id)}
                          className="flex h-5 w-4 items-center justify-center rounded-chip text-meta text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised pointer-fine:-mx-1 pointer-fine:h-6 pointer-fine:w-6 pointer-coarse:-mx-1 pointer-coarse:-my-2.5 pointer-coarse:h-11 pointer-coarse:w-11">
                          <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${isFolded ? '' : 'rotate-90'}`} />
                        </button>
                      )}
                    </span>
                  )}
                  <SidebarItem
                    data-space-goal={g.id}
                    depth={n.depth}
                    label={title}
                    active={openId === g.id}
                    collapsed={collapsed}
                    badge={<span className="text-meta tabular-nums text-muted">{pct}</span>}
                    onClick={() => navigate({ view: 'goals', id: g.id })}
                    onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => onRowKey(e, n)}
                  />
                </li>
              )
            })}
          </ul>
        </SidebarGroup>
      {creating && <GoalForm stats={model.stats} measures={model.measures} goals={model.goals} habits={model.ctx.allTasks ?? model.ctx.tasks} today={today} onClose={() => setCreating(false)} />}
    </div>
  )
}
