// @vitest-environment happy-dom
// Subgoals nesting and folding on the Goals screen (fork: goals-sidebar-tree). The Stats, Goals and
// Measures links are primary destinations since sidebar-reorder (sidebar tests).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { COLLAPSED_GOALS_KEY } from '../../lib/goalTree'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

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
    // A goal without subgoals keeps the fold's slot, so its title lines up with Health's.
    const slot = (id: string) => document.querySelector(`[data-goal-row="${id}"] > div > [data-goal-fold-slot]`)
    expect(slot(c)).not.toBeNull()
    expect(slot(b)).not.toBeNull()
    expect(slot(a)).toBeNull()
    // The rows step their figures aside by the list's width, not the window's (goals-rows).
    expect(document.querySelector('[data-goals-list]')!.className).toContain('@container/goals')
    const line = document.querySelector(`[data-goal-row="${c}"] > div > button:last-child`)!
    expect(line.querySelector('.\\@min-\\[36rem\\]\\/goals\\:inline')!.textContent).toMatch(/^ · /)
    const narrow = [...line.querySelectorAll('.hidden')].map((el) => el.className.match(/@min-\[(\d+)rem\]\/goals/)?.[1])
    expect(narrow).toEqual(['36', '30'])
    expect(line.querySelector('[data-trend], .tabular-nums.w-10')).not.toBeNull()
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
