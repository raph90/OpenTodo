// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { COLLAPSED_GOALS_KEY, setCollapsedGoals } from '../../lib/goalTree'
import { setGoalsOn } from '../../lib/goalPrefs'
import type { User } from '../../lib/types'
import { click, key, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { Sidebar } from '../Sidebar'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('reveals both paths to a shared goal temporarily and moves focus within the chosen path', async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  await setGoalsOn(true)
  const dates = { start_date: null, target_date: null }
  const fitness = await createGoal({ ...dates, title: 'Fitness' }, 1)
  const race = await createGoal({ ...dates, title: 'Race' }, 2)
  const run = await createGoal({ ...dates, title: 'Run', parent_id: fitness }, 3)
  const trail = await createGoal({ ...dates, title: 'Trail', parent_id: run }, 4)
  await db.goalLinks.put({ id: 'race-run', goal_id: race, target_kind: 'goal', target_id: run, weight: 1, position: 1, created_at: 5, deleted_at: null, _clock: {} })
  await setCollapsedGoals(new Set([fitness, race, run]))
  const sidebar = (id?: string) => <Sidebar route={{ view: 'goals', entryTab: 'goals', id }} user={{ id: 'u1', name: 'Ada' } as User} />
  const r = await render(sidebar(trail))
  const rows = (id: string) => [...r.container.querySelectorAll<HTMLButtonElement>(`[data-space-goal="${id}"]`)]
  await waitFor(() => rows(trail).length === 2, 'all ancestors revealed')
  expect(await getMeta(COLLAPSED_GOALS_KEY, [])).toEqual([fitness, race, run])
  await click(r.container.querySelector(`[data-fold-goal="${fitness}"]`)!)
  await waitFor(() => rows(trail).length === 1, 'manual fold takes precedence over temporary reveal')
  expect(await getMeta(COLLAPSED_GOALS_KEY, [])).toEqual([fitness, race, run])
  await r.rerender(sidebar())
  await waitFor(() => rows(run).length === 0, 'folds restored')
  await key(rows(race)[0], 'ArrowRight')
  await waitFor(() => rows(run).length === 1, 'Race open')
  await click(r.container.querySelector(`[data-fold-goal="${fitness}"]`)!)
  await waitFor(() => rows(run).length === 2, 'Fitness open')
  await key(rows(race)[0], 'ArrowRight')
  expect(document.activeElement).toBe(rows(run)[1])
  await key(rows(run)[1], 'ArrowLeft')
  expect(document.activeElement).toBe(rows(race)[0])
  await key(rows(run)[1], 'ArrowRight')
  await waitFor(() => rows(trail).length === 2, 'shared fold opens under both parents')
  await key(rows(race)[0], 'ArrowLeft')
  await waitFor(() => rows(run).length === 1, 'Race folded')
  await click(rows(run)[0])
  expect(location.pathname).toBe(`/goals/${run}`)
  await r.unmount()
})

it.each([1280, 390])('offers Stats, Goals and Measures among the primary destinations, with no goal list, at %i px (sidebar-reorder)', async (width) => {
  await db.delete()
  await db.open()
  await setGoalsOn(true)
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('pointer: fine') ? width === 1280 : q.includes('pointer: coarse') ? width === 390 : minWidthPx(q) <= width,
    media: q, addEventListener() {}, removeEventListener() {},
  }))
  const r = await render(<Sidebar route={{ view: 'goals', tab: 'stats' }} user={{ id: 'u1', name: 'Ada' } as User} />)
  const links = () => [...r.container.querySelectorAll<HTMLButtonElement>('[data-sidebar-primary] [data-destination="goals"]')]
  await waitFor(() => links().length === 3, 'the links')
  expect(r.container.querySelector('[data-space-goal]')).toBeNull()
  expect(links().map((el) => el.textContent)).toEqual(['Stats', 'Goals', 'Measures'])
  expect(links()[0].getAttribute('aria-current')).toBe('page')
  await click(links()[2])
  expect(location.pathname).toBe('/goals/measures')
  await r.unmount()
})
