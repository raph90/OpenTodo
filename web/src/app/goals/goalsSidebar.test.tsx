// @vitest-environment happy-dom
// The sidebar's Stats, Goals and Measures links (no goal list there since steady-sidebar), and
// subgoals nesting and folding on the Goals screen (fork: goals-sidebar-tree).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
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
    const measures = document.querySelectorAll<HTMLButtonElement>('nav[data-goals-links] [data-sidebar-item]')[2]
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
    const measures = document.querySelectorAll<HTMLButtonElement>('nav[data-goals-links] [data-sidebar-item]')[2]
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

  it('shows the tab links with no goal list under them, and highlights the remembered tab (steady-sidebar)', async () => {
    localStorage.setItem('ot.goals.tab', 'measures')
    const r = await mount()
    const links = [...document.querySelectorAll<HTMLButtonElement>('nav[data-goals-links] [data-sidebar-item]')]
    expect(links.map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
    expect(links[2].getAttribute('aria-current')).toBe('page')
    expect(document.querySelector('[data-sidebar-new-goal], [data-space-goal]')).toBeNull()
    await click(links[0])
    expect(location.pathname).toBe('/goals/stats')
    await r.unmount()
    const again = await mount()
    expect(document.querySelector('nav [aria-current="page"]')?.textContent).toBe('Stats')
    await again.unmount()
  })
})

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
