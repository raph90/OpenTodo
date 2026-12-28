// @vitest-environment happy-dom
// The Plan tab of the Goals space (fork change goal-plan-tab): every goal's planned items
// for a period, by goal or by day, ticked and caught up from the tab.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { db } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { setDateTime } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import GoalsScreen from './GoalsScreen'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 0, 14, 12, 0)) // Wednesday 14 January 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const q = (s: string) => document.querySelector<HTMLElement>(s)
const qa = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]

/** Choose Day, Week or Month on the switch, as a person would. */
async function period(label: string) {
  await waitFor(() => !!q('[data-plan-length]'), 'switch')
  const b = [...q('[data-plan-length]')!.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === label)!
  if (b.getAttribute('aria-checked') !== 'true' && b.getAttribute('aria-pressed') !== 'true') await click(b)
}

async function planned(title: string, date: string, goals: string[], done = false) {
  const id = await createTask({ title, due: { date } })
  await updateTask(id, { plan_goal_id: goals[0], plan_goal_ids: goals.slice(1), ...(done ? { completed_at: Date.parse(`${date}T09:00:00`) } : {}) })
  return id
}

it('reads nothing planned when no goal has an item in the period', async () => {
  const today = logicalToday()
  await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const page = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q('[data-plan-tab]'), 'tab')
  expect(q('[data-plan-tab]')!.textContent).toContain('Nothing planned')
  await page.unmount()
})

it('groups the day by goal, names an item on two plans under each, and counts it once', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const sleep = await createGoal({ title: 'Sleep well', start_date: today, target_date: addDaysISO(today, 60) })
  const run = await planned('Run', today, [fit, sleep], true)
  const gym = await planned('Gym', today, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Day')
  await waitFor(() => qa('[data-plan-item]').length === 2, 'rows')
  // Day is one list: no grouping switch.
  expect(q('[data-plan-grouping]')).toBeNull()
  expect(q('[data-plan-summary]')!.textContent).toBe('1 of 1 kept · 1 to go')
  expect(qa('[data-plan-day]')).toHaveLength(1)
  expect(qa(`[data-plan-item="${run}"]`)).toHaveLength(1)
  expect(q(`[data-plan-item="${run}"] [data-plan-note]`)!.textContent).toBe('For Get fit, Sleep well')
  expect(q(`[data-plan-item="${gym}"]`)!.dataset.planStatus).toBe('pending')
  await page.unmount()
})

it('by goal in a week: each goal heading has its tally and its rows name their day', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const sleep = await createGoal({ title: 'Sleep well', start_date: today, target_date: addDaysISO(today, 60) })
  await planned('Run', today, [fit, sleep])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => qa('[data-plan-goal]').length === 2, 'goals')
  expect(qa('[data-plan-goal-tally]').map((x) => x.textContent)).toEqual(['1 to go', '1 to go'])
  expect(q('[data-plan-summary]')!.textContent).toBe('1 to go')
  expect(q(`[data-plan-goal="${fit}"] [data-plan-note]`)!.textContent).toBe('Today')
  await page.unmount()
})

it('the tick completes an item, and Move to today catches up a missed one', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  const gym = await planned('Gym', today, [fit])
  const run = await planned('Run', addDaysISO(today, -1), [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => !!q(`[data-plan-item="${gym}"]`) && !!q(`[data-plan-item="${run}"]`), 'rows')
  await click(q(`[data-plan-item="${gym}"] [data-plan-check]`)!)
  await waitFor(() => q(`[data-plan-item="${gym}"]`)?.dataset.planStatus === 'kept', 'kept')
  expect(q(`[data-plan-item="${run}"]`)!.dataset.planStatus).toBe('missed')
  await click(q(`[data-plan-item="${run}"] [aria-label="Menu for Run"]`)!)
  await waitFor(() => qa('[role="menuitem"]').some((m) => m.textContent?.includes('Move to today')), 'menu')
  await click(qa('[role="menuitem"]').find((m) => m.textContent?.includes('Move to today'))!)
  await waitFor(() => (q(`[data-plan-item="${run}"]`)?.dataset.planStatus) === 'pending', 'moved')
  expect((await db.tasks.get(run))!.due?.date).toBe(today)
  await page.unmount()
})

it('a month reads week by week, past weeks folded, and a week folds', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: '2026-01-01', target_date: addDaysISO(today, 60) })
  const gym = await planned('Gym', today, [fit])
  const early = await planned('Swim', '2026-01-06', [fit], true)
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Month')
  await waitFor(() => !!q(`[data-plan-item="${gym}"]`), 'row')
  // Weeks cut at the month: 1–4, 5–11, 12–18; the past week holding Swim starts folded, with its tally.
  expect(qa('[data-plan-week]').map((w) => w.dataset.planWeek)).toEqual(['2026-01-05', '2026-01-12'])
  expect(q('[data-plan-fold="2026-01-05"]')!.getAttribute('aria-expanded')).toBe('false')
  expect(q('[data-plan-week="2026-01-05"] [data-plan-week-tally]')!.textContent).toBe('1 of 1 kept')
  expect(q(`[data-plan-item="${early}"]`)).toBeNull()
  const fold = q('[data-plan-fold="2026-01-12"]')!
  expect(fold.getAttribute('aria-expanded')).toBe('true')
  await click(fold)
  await waitFor(() => !q(`[data-plan-item="${gym}"]`), 'folded')
  expect(JSON.parse(localStorage.getItem('ot.plan-tab.folds')!)[fold.dataset.planFold!]).toBe(false)
  await page.unmount()
})

it('steps to the next period and Today comes back', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  await planned('Gym', today, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => qa('[data-plan-item]').length === 1, 'row')
  expect(q('[data-plan-today]')).toBeNull()
  await click(q('[data-plan-next]')!)
  await waitFor(() => qa('[data-plan-item]').length === 0, 'next week empty')
  await click(q('[data-plan-today]')!)
  await waitFor(() => qa('[data-plan-item]').length === 1, 'back')
  await page.unmount()
})
