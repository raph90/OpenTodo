// @vitest-environment happy-dom
// Subgoals nesting and folding on the Goals screen (fork: goals-sidebar-tree). The Stats, Goals and
// Measures links are primary destinations since sidebar-reorder (sidebar tests).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal, logGoalMetric, updateGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { COLLAPSED_GOALS_KEY } from '../../lib/goalTree'
import type { Goal, GoalLink } from '../../lib/types'
import { GoalTreeList } from './GoalTreeList'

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
  it('creates a contributing child from a goal row and cancels without writing', async () => {
    const { setGoalsOn } = await import('../../lib/goalPrefs')
    const { default: GoalsScreen } = await import('./GoalsScreen')
    await setGoalsOn(true)
    const parent = await createGoal({ title: 'Fitness', start_date: null, target_date: null })
    const r = await render(<GoalsScreen entryTab="goals" />)
    const add = () => r.container.querySelector<HTMLButtonElement>('[aria-label="Add subgoal to Fitness"]')!
    await waitFor(() => !!r.container.querySelector('[data-goal-row]'), 'goal')
    expect(add()).toBeTruthy()
    add().focus()
    await click(add())
    const form = () => document.querySelector<HTMLFormElement>('[data-goal-form]')
    await waitFor(() => !!form(), 'new goal')
    expect(form()!.querySelector<HTMLInputElement>('[aria-label="Counts towards Fitness"]')?.checked).toBe(true)
    await click([...form()!.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    await waitFor(() => !form())
    expect(await db.goals.count()).toBe(1)
    expect(await db.goalLinks.count()).toBe(0)
    await click(add())
    await waitFor(() => !!form())
    await type(form()!.querySelector<HTMLInputElement>('[data-goal-title]')!, 'Run')
    await click(form()!.querySelector('[data-goal-save]')!)
    await waitFor(() => !!r.container.querySelector(`[data-subgoals="${parent}"] [data-goal-row]`), 'nested goal')
    const child = await db.goals.filter((g) => g.title === 'Run').first()
    expect(await db.goalLinks.toArray()).toMatchObject([{ goal_id: parent, target_id: child!.id, target_kind: 'goal', weight: 1, contributes: true }])
    await r.unmount()
  })

  it('loads repeated paths in batches instead of expanding every path at once', async () => {
    const goals = Array.from({ length: 18 }, (_, i) => ({ id: String(i), position: i } as Goal))
    const links = goals.slice(2).flatMap((g, i) => [0, 1].map((offset) => ({
      id: `${i}:${offset}`, goal_id: String(i - i % 2 + offset), target_id: g.id, target_kind: 'goal',
    } as GoalLink)))
    const r = await render(<GoalTreeList goals={goals} links={links} renderGoal={(g) => g.id} />)
    const count = () => r.container.querySelectorAll('[data-goal-row]').length
    await waitFor(() => count() > 0, 'first paths')
    const first = count()
    expect(first).toBeLessThan(1022)
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Show more')!)
    await waitFor(() => count() > first, 'more paths')
    await r.unmount()
  })

  it('shows both paths to Run but only one tracker, history and completed row', async () => {
    const { setGoalsOn } = await import('../../lib/goalPrefs')
    const { default: GoalsScreen } = await import('./GoalsScreen')
    const { GoalTrackerStrip } = await import('./GoalTrackers')
    await setGoalsOn(true)
    const dates = { start_date: null, target_date: null }
    const fitness = await createGoal({ ...dates, title: 'Fitness' }, 1)
    const race = await createGoal({ ...dates, title: 'Race' }, 2)
    const run = await createGoal({ ...dates, title: 'Run', parent_id: fitness, pinned_to_today: true, metric_kind: 'total', metric_target: 10 }, 3)
    await db.goalLinks.put({ id: 'race-run', goal_id: race, target_kind: 'goal', target_id: run, weight: 1, position: 1, created_at: 4, deleted_at: null, _clock: {} })
    const r = await render(<><GoalsScreen entryTab="goals" /><GoalTrackerStrip today="2026-01-15" scope="today" /></>)
    const rows = () => [...r.container.querySelectorAll<HTMLElement>('[data-goal-row]')].map((el) => el.dataset.goalRow)
    const button = (id: string) => r.container.querySelector<HTMLButtonElement>(`[data-goal-row="${id}"] > div > [data-goal-open]`)!
    await waitFor(() => rows().length === 4 && !!r.container.querySelector('[data-goal-tracker]'), 'both paths')
    expect(rows()).toEqual([fitness, run, race, run])
    expect(r.container.querySelectorAll(`[data-goal-tracker="${run}"]`)).toHaveLength(1)
    await key(button(fitness), 'ArrowLeft')
    await waitFor(() => rows().length === 3, 'Fitness folded')
    expect(rows()).toEqual([fitness, race, run])
    await key(button(run), 'ArrowLeft')
    expect(document.activeElement).toBe(button(race))
    await key(button(fitness), 'ArrowRight')
    await waitFor(() => rows().length === 4, 'both paths restored')
    for (const el of r.container.querySelectorAll(`[data-goal-row="${run}"] [data-goal-open]`)) {
      await click(el)
      expect(location.pathname).toBe(`/goals/${run}`)
    }
    await r.rerender(<GoalsScreen id={run} />)
    await waitFor(() => !!r.container.querySelector('[aria-label="Metric history"]'), 'Run history')
    await logGoalMetric(run, '2026-01-15', 2, 'Trail')
    const entries = () => r.container.querySelectorAll('[aria-label="Metric history"] li')
    await waitFor(() => entries().length > 0, 'Run reading')
    expect(entries()).toHaveLength(1)
    expect(entries()[0].textContent).toContain('Trail')
    await updateGoal(fitness, { done_at: 5 })
    await r.rerender(<GoalsScreen entryTab="goals" />)
    await waitFor(() => rows().length === 2, 'one open parent')
    expect(rows()).toEqual([race, run])
    expect(button(run).closest('li')?.dataset.goalDepth).toBe('1')
    await updateGoal(race, { done_at: 6 })
    await waitFor(() => rows().length === 1, 'Run at the top level')
    expect(button(run).closest('li')?.dataset.goalDepth).toBeUndefined()
    await updateGoal(run, { done_at: 7 })
    await waitFor(() => rows().length === 0, 'no open goals')
    await click(r.container.querySelector('[aria-label="Completed"] button')!)
    expect([...r.container.querySelectorAll('[aria-label="Completed"] li')].filter((el) => el.textContent?.includes('Run'))).toHaveLength(1)
    await r.unmount()
  })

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
    const line = document.querySelector(`[data-goal-row="${c}"] > div > [data-goal-open]`)!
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

  it('orders goals by hand with Alt+Up and Alt+Down and by dragging the grip, or by date from the menu (goal-manual-order)', async () => {
    const { setGoalsOn } = await import('../../lib/goalPrefs')
    const { default: GoalsScreen } = await import('./GoalsScreen')
    const { act } = await import('react')
    await setGoalsOn(true)
    const late = await createGoal({ title: 'Late', start_date: null, target_date: '2027-09-01' }, 1)
    const soon = await createGoal({ title: 'Soon', start_date: null, target_date: '2027-02-01' }, 2)
    const open = await createGoal({ title: 'Open', start_date: null, target_date: null }, 3)
    const r = await render(<GoalsScreen entryTab="goals" />)
    const order = () => [...r.container.querySelectorAll<HTMLElement>('[data-goals-list] > li[data-goal-row]')].map((li) => li.dataset.goalRow)
    await waitFor(() => order().length === 3, 'goals')
    expect(order()).toEqual([late, soon, open])
    await key(r.container.querySelector<HTMLElement>(`li[data-goal-row="${late}"] > div > button[data-goal-open]`)!, 'ArrowDown', { altKey: true })
    await waitFor(() => order()[0] === soon, 'moved down')
    expect(order()).toEqual([soon, late, open])
    // Drag Open's handle: it hovers over Late's top half, then is released on Soon's top half.
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
    const rowOf = (id: string, top: number) => {
      const el = r.container.querySelector<HTMLElement>(`li[data-goal-row="${id}"] > div`)!
      el.getBoundingClientRect = () => ({ top, bottom: top + 40, height: 40, left: 0, right: 400, width: 400, x: 0, y: top, toJSON() {} }) as DOMRect
      return el
    }
    const soonRow = rowOf(soon, 100)
    const lateRow = rowOf(late, 140)
    document.elementFromPoint = () => lateRow
    await act(async () => { r.container.querySelector(`[data-goal-grip="${open}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 145 })) })
    document.elementFromPoint = () => soonRow
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 105 })) })
    await waitFor(() => order()[0] === open, 'dragged to the top')
    expect(order()).toEqual([open, soon, late])
    // Hovering Late and releasing outside the list moves nothing.
    document.elementFromPoint = () => lateRow
    await act(async () => { r.container.querySelector(`[data-goal-grip="${open}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 165 })) })
    document.elementFromPoint = () => document.body
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 400 })) })
    expect(order()).toEqual([open, soon, late])
    // A finger drags the handle at once, with no hold: Late above Soon.
    const touch = { ...init, pointerType: 'touch', pointerId: 2 }
    document.elementFromPoint = () => soonRow
    await act(async () => { r.container.querySelector(`[data-goal-grip="${late}"]`)!.dispatchEvent(new PointerEvent('pointerdown', touch)) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...touch, clientY: 105 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...touch, clientY: 105 })) })
    await waitFor(() => order()[1] === late, 'touch drag')
    expect(order()).toEqual([open, late, soon])
    // A click on the handle, without dragging, offers Move down.
    const grip = r.container.querySelector<HTMLElement>(`[data-goal-grip="${open}"]`)!
    await act(async () => { grip.dispatchEvent(new PointerEvent('pointerdown', { ...init, button: 2 })); window.dispatchEvent(new PointerEvent('pointerup', init)) })
    await click(grip)
    const moveDown = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('Move down'))
    await waitFor(() => !!moveDown(), 'the Move menu')
    await click(moveDown()!)
    await waitFor(() => order()[0] === late, 'moved down from the menu')
    expect(order()).toEqual([late, open, soon])
    await click(r.container.querySelector<HTMLElement>('button[aria-label="More actions"]')!)
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((el) => el.textContent?.includes('Sort by date'))!)
    await waitFor(() => r.container.querySelector('[data-goals-order="date"]') !== null, 'by date')
    expect(order()).toEqual([soon, late, open])
    expect(r.container.querySelector('[data-goal-grip]')).toBeNull()
    await r.unmount()
  })
})
