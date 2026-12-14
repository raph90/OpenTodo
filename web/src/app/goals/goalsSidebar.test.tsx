// @vitest-environment happy-dom
// Subgoals nest under their goal in the sidebar and goals fold (fork: goals-sidebar-tree).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { GoalsSidebar } from './GoalsSidebar'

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
