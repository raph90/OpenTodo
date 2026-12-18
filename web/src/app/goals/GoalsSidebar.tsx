// The sidebar's Goals space (OpenSpec change goals): lists open goals with
// their progress percentage; lazy-loaded like HabitsSidebar. Subgoals nest under
// their goal and goals fold (fork: goals-sidebar-tree), as the projects do.
import { type KeyboardEvent, useMemo, useState } from 'react'
import { inlineKey } from '../../lib/direction'
import { goalTreeRows, toggleCollapsedGoal, useCollapsedGoals, type GoalTreeRow } from '../../lib/goalTree'
import { t } from '../../lib/i18n'
import { CatalogueIcon, Icon, SidebarGroup, SidebarGroupAction, SidebarItem } from '../../ui'
import { navigate, navigateFromSidebar, type Route } from '../router'
import { goalsTabs, selectGoalsTab, useGoalsTab } from './goalsTabs'
import { MAX_INDENT } from '../TaskRow'
import { useToday } from '../useViews'
import { GoalForm } from './GoalForm'
import { useGoalsModel } from './useGoalsModel'

const INDENT_REM = 1
const EMPTY = new Set<string>()

const focusRow = (id: string | null) => {
  if (id) document.querySelector<HTMLElement>(`[data-space-goal="${id}"]`)?.focus()
}

const tabIcons = { stats: 'chart-column', goals: 'flag', measures: 'trending-up' } as const

export function GoalsSidebar({ route, collapsed, onCloseDrawer }: { route: Route; collapsed: boolean; onCloseDrawer?: () => void }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const openId = route.view === 'goals' ? route.id : undefined
  const tab = useGoalsTab(route.view === 'goals' ? route.tab : undefined)
  const folded = useCollapsedGoals() ?? EMPTY
  const [creating, setCreating] = useState(false)
  const rows = useMemo(() => goalTreeRows(model.open, folded, openId), [model.open, folded, openId])

  /** Left folds (or climbs to the parent), Right unfolds (or descends to the first subgoal), as on project rows. */
  function onRowKey(e: KeyboardEvent<HTMLButtonElement>, n: GoalTreeRow) {
    const k = inlineKey(e)
    if (k !== 'ArrowLeft' && k !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    const has = n.parent
    if (k === 'ArrowLeft') {
      if (has && !n.folded) void toggleCollapsedGoal(n.goal.id, true)
      else focusRow(n.goal.parent_id)
    } else if (has && n.folded) void toggleCollapsedGoal(n.goal.id, false)
    else if (has) focusRow(rows[rows.indexOf(n) + 1]?.goal.id ?? null)
  }

  return (
    <div data-sidebar-goals>
      <nav className="space-y-0.5" aria-label={t('Goals and stats')} data-sidebar-primary>
        {goalsTabs().map(({ id, label }) => (
          <SidebarItem key={id} icon={tabIcons[id]} label={label} collapsed={collapsed} data-destination="goals"
            active={route.view === 'goals' && !openId && !route.stat && !route.measure && tab === id}
            onClick={() => { selectGoalsTab(id, navigateFromSidebar); onCloseDrawer?.() }} />
        ))}
      </nav>
      {/* The heading stays with no goal open, for its New goal (fork: goals-sidebar-add). */}
      <SidebarGroup title={t('Active goals')} collapsed={collapsed} testId="sidebar-goals-active"
        actions={<SidebarGroupAction onClick={() => setCreating(true)} aria-label={t('New goal')} data-sidebar-new-goal><Icon name="plus" size="xs" /></SidebarGroupAction>}>
          <ul role="tree">
            {rows.map((n) => {
              const g = n.goal
              const ev = model.evaluate(g, 'whole')
              const pct = `${Math.round(ev.progress * 100)}%`
              const has = n.parent
              const isFolded = n.folded
              const title = g.title || t('Untitled')
              const levels = collapsed ? 0 : Math.min(n.depth, MAX_INDENT)
              return (
                <li key={g.id} data-goal-row={g.id} role="treeitem" aria-level={n.depth + 1} aria-expanded={has ? !isFolded : undefined}
                  className="relative mb-0.5 flex items-center rounded-control" style={{ paddingInlineStart: collapsed ? 0 : `${levels * INDENT_REM}rem` }}>
                  {!collapsed && (
                    <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
                      {has && (
                        <button type="button" data-goal-fold={g.id} tabIndex={-1} aria-label={isFolded ? t('Expand {name}', { name: title }) : t('Collapse {name}', { name: title })}
                          onClick={() => void toggleCollapsedGoal(n.goal.id)}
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
                    leading={g.icon && <CatalogueIcon name={g.icon} />}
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
