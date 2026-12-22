// @vitest-environment happy-dom
// Subgoals nest under their goal in the sidebar and goals fold (fork: goals-sidebar-tree).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, waitFor } from '../../ui/test-utils'
import type { Goal } from '../../lib/types'
import { COLLAPSED_GOALS_KEY } from '../../lib/goalTree'
import { GoalsSidebar } from './GoalsSidebar'
import { navigate, setLeaveGuard } from '../router'
import { useSettingsLeaveGuard } from '../SettingsSaveBar'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

const row = (id: string) => document.querySelector<HTMLElement>(`[data-space-goal="${id}"]`)
const item = (id: string) => row(id)?.closest<HTMLElement>('[role="treeitem"]') ?? null
const shown = (id: string) => row(id) !== null

async function seed() {
  const a = await createGoal({ title: 'Health', start_date: null, target_date: null }, 1)
  const b = await createGoal({ title: 'Run', start_date: null, target_date: null, parent_id: a }, 2)
  const c = await createGoal({ title: 'Solo', start_date: null, target_date: null }, 3)
  return { a, b, c }
}
const mount = () => render(<GoalsSidebar route={{ view: 'goals' }} collapsed={false} />)

describe('goals tree in the sidebar', () => {
  it('saves a new tab after Discard but not Cancel in the Settings leave dialog', async () => {
    const discard = vi.fn()
    function DirtySettings() {
      return useSettingsLeaveGuard(true, discard)
    }
    localStorage.setItem('ot.goals.tab', 'stats')
    navigate({ view: 'settings' })
    const r = await render(<><DirtySettings /><GoalsSidebar route={{ view: 'settings' }} collapsed={false} /></>)
    const measures = document.querySelectorAll<HTMLButtonElement>('nav[data-sidebar-primary] [data-sidebar-item]')[2]
    const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!
    await click(measures)
    await click(button('Cancel'))
    expect(location.pathname).toBe('/settings')
    expect(discard).not.toHaveBeenCalled()
    expect(localStorage.getItem('ot.goals.tab')).toBe('stats')
    await click(measures)
    await click(button('Discard'))
    expect(discard).toHaveBeenCalledOnce()
    expect(location.pathname).toBe('/goals/measures')
    expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
    await r.unmount()
  })

  it('only saves a tab once Settings allows navigation', async () => {
    navigate({ view: 'settings' })
    const r = await render(<GoalsSidebar route={{ view: 'settings' }} collapsed={false} />)
    const measures = document.querySelectorAll<HTMLButtonElement>('nav[data-sidebar-primary] [data-sidebar-item]')[2]
    let proceed!: () => void
    setLeaveGuard((go) => { proceed = go; return true })
    try {
      await click(measures)
      expect(location.pathname).toBe('/settings')
      expect(localStorage.getItem('ot.goals.tab')).toBeNull()
      await click(measures)
      await act(async () => proceed())
      expect(location.pathname).toBe('/goals/measures')
      expect(localStorage.getItem('ot.goals.tab')).toBe('measures')
    } finally { setLeaveGuard(null); await r.unmount() }
  })

  it.each([
    { tab: 'stats', label: 'Stats', detail: { stat: 'fitness' } },
    { tab: 'measures', label: 'Measures', detail: { measure: 'weight' } },
  ] as const)('marks $label as current only on its list', async ({ tab, label, detail }) => {
    const r = await render(<GoalsSidebar route={{ view: 'goals', tab }} collapsed={false} />)
    const current = () => [...r.container.querySelectorAll('nav [aria-current="page"]')].map((link) => link.textContent)
    expect(current()).toEqual([label])
    await r.rerender(<GoalsSidebar route={{ view: 'goals', tab, ...detail }} collapsed={false} />)
    expect(current()).toEqual([])
    await r.unmount()
  })

  it('puts tab links above Active goals and highlights the remembered tab', async () => {
    localStorage.setItem('ot.goals.tab', 'measures')
    const r = await mount()
    const links = [...document.querySelectorAll<HTMLButtonElement>('nav[data-sidebar-primary] [data-sidebar-item]')]
    expect(links.map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
    expect(links[2].getAttribute('aria-current')).toBe('page')
    await waitFor(() => !!document.querySelector('[data-sidebar-new-goal]'), 'Active goals')
    expect(links[2].compareDocumentPosition(document.querySelector('[data-sidebar-new-goal]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await click(links[0])
    expect(location.pathname).toBe('/goals/stats')
    await r.unmount()
    const again = await mount()
    expect(document.querySelector('nav [aria-current="page"]')?.textContent).toBe('Stats')
    await again.unmount()
  })

  it('nests subgoals under their parent', async () => {
    const { a, b } = await seed()
    await mount()
    await waitFor(() => shown(b), 'subgoal')
    expect(document.querySelector('[role="tree"]')).not.toBeNull()
    expect(item(a)!.getAttribute('aria-level')).toBe('1')
    expect(item(b)!.getAttribute('aria-level')).toBe('2')
    expect(item(a)!.getAttribute('aria-expanded')).toBe('true')
  })

  it('folds, and the fold survives a remount', async () => {
    const { a, b } = await seed()
    const r = await mount()
    await waitFor(() => shown(b), 'subgoal')
    await click(item(a)!.querySelector<HTMLButtonElement>('button[aria-expanded], button[aria-label^="Collapse"]')!)
    await waitFor(() => !shown(b), 'folded')
    expect(item(a)!.getAttribute('aria-expanded')).toBe('false')
    expect(await getMeta<string[]>('collapsedGoals', [])).toEqual([a])
    await r.unmount()
    await mount()
    await waitFor(() => shown(a), 'parent')
    expect(shown(b)).toBe(false)
    expect(item(a)!.getAttribute('aria-expanded')).toBe('false')
  })

  it('Left folds then climbs to the parent; Right unfolds then descends', async () => {
    const { a, b } = await seed()
    await mount()
    await waitFor(() => shown(b), 'subgoal')
    row(a)!.focus()
    await key(row(a)!, 'ArrowLeft')
    await waitFor(() => !shown(b), 'folded')
    await key(row(a)!, 'ArrowRight')
    await waitFor(() => shown(b), 'unfolded')
    await key(row(a)!, 'ArrowRight')
    expect(document.activeElement).toBe(row(b))
    await key(row(b)!, 'ArrowLeft')
    expect(document.activeElement).toBe(row(a))
  })

  it('shows a subgoal of a done parent at the top level', async () => {
    const { a, b } = await seed()
    await updateGoal(a, { done_at: Date.now() })
    await mount()
    await waitFor(() => shown(b), 'subgoal')
    expect(shown(a)).toBe(false)
    expect(item(b)!.getAttribute('aria-level')).toBe('1')
  })

  it('gives a goal without subgoals no chevron', async () => {
    const { a, c } = await seed()
    await mount()
    await waitFor(() => shown(c), 'solo')
    expect(item(c)!.querySelector('button[aria-label^="Collapse"], button[aria-label^="Expand"]')).toBeNull()
    expect(item(c)!.hasAttribute('aria-expanded')).toBe(false)
    expect(item(a)!.querySelector('button[aria-label^="Collapse"]')).not.toBeNull()
  })
})

// The Goals screen's list nests subgoals under their goal too (fork: goals-nested-list).
describe('goals tree on the Goals screen', () => {
  it('lists a subgoal right under its goal, indented', async () => {
    const { setGoalsOn } = await import('../../lib/goalPrefs')
    const { default: GoalsScreen } = await import('./GoalsScreen')
    await setGoalsOn(true)
    const a = await createGoal({ title: 'Health', start_date: null, target_date: null }, 1)
    const c = await createGoal({ title: 'Solo', start_date: null, target_date: null }, 2)
    const b = await createGoal({ title: 'Run', start_date: null, target_date: null, parent_id: a }, 3)
    localStorage.setItem('ot.goals.tab', 'goals')
    const r = await render(<GoalsScreen />)
    await waitFor(() => document.querySelectorAll('[data-goal-row]').length === 3, 'three goals')
    const order = [...document.querySelectorAll<HTMLElement>('[data-goal-row]')].map((x) => x.dataset.goalRow)
    expect(order.indexOf(b)).toBe(order.indexOf(a) + 1)
    expect(order).toContain(c)
    expect(document.querySelector<HTMLElement>(`[data-goal-row="${b}"]`)!.dataset.goalDepth).toBe('1')
    expect(document.querySelector<HTMLElement>(`[data-goal-row="${a}"]`)!.dataset.goalDepth).toBeUndefined()
    // The nesting is the list's own, for a screen reader too (review of #68).
    expect(document.querySelector(`[data-goal-row="${a}"] [data-goal-row="${b}"]`)).not.toBeNull()
    expect(document.querySelector(`[data-goal-row="${a}"] [data-goal-row="${c}"]`)).toBeNull()
    await r.unmount()
  })

  it('folds a goal\'s subgoals and keeps it folded, shared with the sidebar (goals-fold-subgoals)', async () => {
    const { setGoalsOn } = await import('../../lib/goalPrefs')
    const { default: GoalsScreen } = await import('./GoalsScreen')
    await setGoalsOn(true)
    const a = await createGoal({ title: 'Health', start_date: null, target_date: null }, 1)
    const c = await createGoal({ title: 'Solo', start_date: null, target_date: null }, 2)
    const b = await createGoal({ title: 'Run', start_date: null, target_date: null, parent_id: a }, 3)
    localStorage.setItem('ot.goals.tab', 'goals')
    const r = await render(<GoalsScreen />)
    await waitFor(() => !!document.querySelector(`[data-goal-row="${b}"]`), 'open at first')
    const fold = () => document.querySelector<HTMLButtonElement>(`[data-fold-goal="${a}"]`)!
    expect(fold().getAttribute('aria-label')).toBe('Subgoals of Health')
    expect(fold().getAttribute('aria-expanded')).toBe('true')
    // Only a goal with subgoals has the control.
    expect(document.querySelector(`[data-fold-goal="${c}"]`)).toBeNull()
    // Nothing clips the buttons' focus rings.
    expect(document.querySelector(`[data-goal-row="${c}"] > div`)!.className).not.toContain('overflow-hidden')
    const before = location.pathname
    await click(fold())
    await waitFor(() => !document.querySelector(`[data-goal-row="${b}"]`), 'Run folded away')
    expect(fold().getAttribute('aria-expanded')).toBe('false')
    expect(location.pathname).toBe(before)
    expect([...(await getMeta<string[]>(COLLAPSED_GOALS_KEY, []))]).toEqual([a])
    await r.unmount()
    const again = await render(<GoalsScreen />)
    await waitFor(() => !!document.querySelector(`[data-fold-goal="${a}"]`), 'Health again')
    expect(document.querySelector(`[data-goal-row="${b}"]`)).toBeNull()
    await click(document.querySelector<HTMLButtonElement>(`[data-fold-goal="${a}"]`)!)
    await waitFor(() => !!document.querySelector(`[data-goal-row="${b}"]`), 'unfolded')
    await again.unmount()
  })
})

// New goal from the sidebar (fork: goals-sidebar-add).
describe('New goal in the sidebar', () => {
  it('the Active goals heading offers +, with no goal yet too, and opens the goal form', async () => {
    const r = await mount()
    await waitFor(() => !!document.querySelector('[data-sidebar-new-goal]'), 'the + button')
    await click(document.querySelector<HTMLElement>('[data-sidebar-new-goal]')!)
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'the goal form')
    await r.unmount()
  })
})

const goal = (id: string, position: number, parent_id: string | null = null) => ({
  id, title: id, start_date: null, target_date: null, parent_id, counts_towards_parent: true, pinned_to_today: false,
  color: '', icon: null, metric_kind: '', metric_start: null, metric_target: null, metric_unit: '', metric_direction: '',
  metric_window_weeks: 0, done_at: 0, position, created_at: 0, deleted_at: null, _clock: {},
}) as unknown as Goal

const rows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-goal-row]')].map((li) => `${li.getAttribute('aria-level')}:${li.dataset.goalRow}`)

describe('GoalsSidebar', () => {
  beforeEach(async () => {
    await db.goals.bulkPut([goal('Fitness', 1), goal('Run', 2, 'Fitness'), goal('Reading', 3)])
  })

  it('nests a sub-goal under its parent and folds it on this device', async () => {
    const view = await render(<GoalsSidebar route={{ view: 'goals' }} collapsed={false} />)
    await waitFor(() => rows(view.container).length === 3, 'three goal rows')
    expect(rows(view.container)).toEqual(['1:Fitness', '2:Run', '1:Reading'])
    expect(view.container.querySelector('[data-goal-row="Fitness"]')!.getAttribute('aria-expanded')).toBe('true')

    await click(view.container.querySelector<HTMLElement>('[data-goal-fold="Fitness"]')!)
    await waitFor(() => rows(view.container).length === 2, 'Run folded away')
    expect(await getMeta(COLLAPSED_GOALS_KEY, [])).toEqual(['Fitness'])
    expect(view.container.querySelector('[data-goal-row="Fitness"]')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('shows the open sub-goal under a folded parent', async () => {
    await db.meta.put({ key: COLLAPSED_GOALS_KEY, value: ['Fitness'] })
    const view = await render(<GoalsSidebar route={{ view: 'goals', id: 'Run' }} collapsed={false} />)
    await waitFor(() => rows(view.container).length === 3, 'Run revealed')
    expect(await getMeta(COLLAPSED_GOALS_KEY, [])).toEqual(['Fitness'])
  })
})
