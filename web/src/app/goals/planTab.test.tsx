// @vitest-environment happy-dom
// The Plan tab of the Goals space (fork change goal-plan-tab): every goal's planned items
// for a period, by goal or by day, ticked and caught up from the tab.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addDaysISO, logicalToday, weekStartOf } from '../../lib/dates'
import { db } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { planOnDays } from '../../lib/goalPlanActions'
import { occurrenceId } from '../../lib/ids'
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
  expect(q('[data-plan-summary]')!.textContent).toBe('1 of 2 kept · 1 to go')
  expect(qa('[data-plan-day]')).toHaveLength(1)
  expect(qa(`[data-plan-item="${run}"]`)).toHaveLength(1)
  expect(q(`[data-plan-item="${run}"] [data-plan-note]`)!.textContent).toBe('Get fit, Sleep well')
  expect(q(`[data-plan-item="${gym}"]`)!.dataset.planStatus).toBe('pending')
  await page.unmount()
})

it('by goal in a week: each goal heading has its tally and its rows sit under their day', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const sleep = await createGoal({ title: 'Sleep well', start_date: today, target_date: addDaysISO(today, 60) })
  await planned('Run', today, [fit, sleep])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => qa('[data-plan-goal]').length === 2, 'goals')
  expect(qa('[data-plan-goal-tally]').map((x) => x.textContent)).toEqual(['0 of 1 kept · 1 to go', '0 of 1 kept · 1 to go'])
  expect(q('[data-plan-summary]')!.textContent).toBe('0 of 1 kept · 1 to go')
  expect(q(`[data-plan-goal="${fit}"] [data-plan-goal-day] h5`)!.textContent).toBe('Today')
  expect(q(`[data-plan-goal="${fit}"] [data-plan-note]`)).toBeNull()
  await page.unmount()
})

// plan-tab-folds
it('by goal, a goal folds to its heading and tally, and stays folded', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const run = await planned('Run', today, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => !!q(`[data-plan-item="${run}"]`), 'the row')
  await click(q(`[data-plan-goal-fold="${fit}"]`)!)
  await waitFor(() => !q(`[data-plan-item="${run}"]`), 'folded')
  expect(q(`[data-plan-goal-fold="${fit}"]`)!.getAttribute('aria-expanded')).toBe('false')
  expect(q(`[data-plan-goal="${fit}"] [data-plan-goal-tally]`)!.textContent).toBe('0 of 1 kept · 1 to go')
  await page.unmount()
  const again = await render(<GoalsScreen tab="plan" />)
  await waitFor(() => !!q(`[data-plan-goal-fold="${fit}"]`), 'the goal again')
  expect(q(`[data-plan-item="${run}"]`)).toBeNull()
  await click(q(`[data-plan-goal-fold="${fit}"]`)!)
  await waitFor(() => !!q(`[data-plan-item="${run}"]`), 'open again')
  await again.unmount()
})

it('by day, a day folds; a past day starts folded, today open; each row names its goals', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  const sleep = await createGoal({ title: 'Sleep well', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  const run = await planned('Run', today, [fit, sleep])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Month')
  await click([...q('[data-plan-grouping]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'By day')!)
  await waitFor(() => !!q(`[data-plan-item="${run}"]`), 'the row')
  expect(q(`[data-plan-item="${run}"] [data-plan-note]`)!.textContent).toBe('Get fit, Sleep well')
  expect(q(`[data-plan-day-fold="${today}"]`)!.getAttribute('aria-expanded')).toBe('true')
  await click(q(`[data-plan-day-fold="${today}"]`)!)
  await waitFor(() => !q(`[data-plan-item="${run}"]`), 'today folded')
  await page.unmount()
})

it('by day, a past day with items starts folded', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  const yesterday = addDaysISO(today, -1)
  const gym = await planned('Gym', yesterday, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await click([...q('[data-plan-grouping]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'By day')!)
  if (yesterday < weekStartOf(today)) await click(q('[data-plan-prev]')!)
  await waitFor(() => !!q(`[data-plan-day-fold="${yesterday}"]`), 'yesterday')
  expect(q(`[data-plan-day-fold="${yesterday}"]`)!.getAttribute('aria-expanded')).toBe('false')
  expect(q(`[data-plan-item="${gym}"]`)).toBeNull()
  // Folded, the bar says what the day missed (review).
  expect(q(`[data-plan-day-fold="${yesterday}"] [data-plan-day-missed]`)!.textContent).toBe('1 missed')
  await click(q(`[data-plan-day-fold="${yesterday}"]`)!)
  await waitFor(() => !!q(`[data-plan-item="${gym}"]`), 'opened')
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

it('Move to… moves an item to another day of the period, as a drag does (PR 189 review)', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 60) })
  const gym = await planned('Gym', today, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await waitFor(() => !!q(`[data-plan-item="${gym}"]`), 'row')
  await click(q(`[data-plan-item="${gym}"] [aria-label="Menu for Gym"]`)!)
  await waitFor(() => qa('[role="menuitem"]').some((m) => m.textContent?.includes('Move to…')), 'menu')
  await click(qa('[role="menuitem"]').find((m) => m.textContent?.includes('Move to…'))!)
  await waitFor(() => qa('[role="option"]').some((o) => o.textContent === 'Friday 16 Jan'), 'the week\'s days')
  // The period's other days only: Monday to Sunday less today.
  expect(qa('[role="option"]')).toHaveLength(6)
  await click(qa('[role="option"]').find((o) => o.textContent === 'Friday 16 Jan')!)
  await waitFor(async () => (await db.tasks.get(gym))!.due?.date === '2026-01-16', 'moved')
  await page.unmount()
})

it('Add to plan opens every week of a month, keeps the folds, and leaves with the tab (PR 189 review)', async () => {
  const { openPanel, panelOccupant } = await import('../panel')
  const { PLAN_TAB_PANEL } = await import('./PlanTab')
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: '2026-01-01', target_date: addDaysISO(today, 60) })
  await planned('Gym', today, [fit])
  await planned('Swim', '2026-01-06', [fit], true)
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Month')
  await waitFor(() => q('[data-plan-fold="2026-01-05"]')?.getAttribute('aria-expanded') === 'false', 'past week folded')
  await act(async () => openPanel(PLAN_TAB_PANEL, () => null))
  await waitFor(() => q('[data-plan-fold="2026-01-05"]')?.getAttribute('aria-expanded') === 'true', 'open while planning')
  // Every day of the month is a drop target.
  expect(qa('[data-plan-day]')).toHaveLength(31)
  expect(localStorage.getItem('ot.plan-tab.folds')).toBeNull()
  await page.unmount()
  expect(panelOccupant()).toBeNull()
})

it('with every fold slot taken, folding an older week still sticks; the least recently changed choice goes (PR 189 review)', async () => {
  const { rememberFold } = await import('./PlanTab')
  // 40 choices for later weeks, made in order.
  let folds: Record<string, boolean> = {}
  for (let i = 0; i < 40; i++) folds = rememberFold(folds, addDaysISO('2027-01-04', 7 * i), false)
  const next = rememberFold(folds, '2026-01-05', true)
  expect(next['2026-01-05']).toBe(true)
  expect(Object.keys(next)).toHaveLength(40)
  // The first choice made is the one dropped, not the week just folded.
  expect('2027-01-04' in next).toBe(false)
  // Changing a kept choice moves it to the end, so it outlives older ones.
  const again = rememberFold(rememberFold(next, '2027-01-11', true), '2026-02-02', false)
  expect(again['2027-01-11']).toBe(true)
  expect('2027-01-18' in again).toBe(false)
})

it('a planned check-in shows its day\'s mark, and right-click Skipped skips that day (goal-plan-check-ins)', async () => {
  const today = logicalToday()
  const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: today } })
  await updateTask(gym, { habit: true })
  const goal = await createGoal({ title: 'Get fit', start_date: today, target_date: addDaysISO(today, 20) })
  await planOnDays(goal, { kind: 'habit', id: gym }, [today], { today })
  const record = occurrenceId(gym, today)
  const r = await render(<GoalsScreen tab="plan" />)
  await period('Day')
  await waitFor(() => q(`[data-plan-item="${record}"] [data-plan-mark]`)?.dataset.planMark === 'open', 'open mark')
  act(() => { q(`[data-plan-item="${record}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
  const item = (label: string) => qa('[role="menuitem"], [role="menuitemcheckbox"]').find((m) => m.textContent?.trim() === label)
  await waitFor(() => !!item('Skipped'), 'the menu')
  await click(item('Skipped')!)
  await waitFor(() => q(`[data-plan-item="${record}"] [data-plan-mark]`)?.dataset.planMark === 'skipped', 'skipped mark')
  expect(q(`[data-plan-item="${record}"] [data-ring="skipped"]`)).not.toBeNull()
  await r.unmount()
})

it('Day shows its one day open, with no fold', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  const gym = await planned('Gym', addDaysISO(today, -1), [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Day')
  await click(q('[data-plan-prev]')!)
  await waitFor(() => !!q(`[data-plan-item="${gym}"]`), 'yesterday open')
  expect(q('[data-plan-day-fold]')).toBeNull()
  expect(q(`[data-plan-item="${gym}"] [data-plan-note]`)!.textContent).toBe('Get fit')
  await page.unmount()
})

it('a row dragged onto a folded day opens the day while it drags and keeps it open after the drop (PR 227 review)', async () => {
  const today = logicalToday()
  const ws = weekStartOf(today)
  const target = today === addDaysISO(ws, 6) ? ws : addDaysISO(ws, 6)
  const fit = await createGoal({ title: 'Get fit', start_date: addDaysISO(today, -10), target_date: addDaysISO(today, 60) })
  await planned('Stretch', target, [fit])
  const gym = await planned('Gym', today, [fit])
  const page = await render(<GoalsScreen tab="plan" />)
  await period('Week')
  await click([...q('[data-plan-grouping]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'By day')!)
  await waitFor(() => !!q(`[data-plan-day-fold="${target}"]`) && !!q(`[data-plan-item="${gym}"]`), 'the days')
  if (q(`[data-plan-day-fold="${target}"]`)!.getAttribute('aria-expanded') === 'true') await click(q(`[data-plan-day-fold="${target}"]`)!)
  await waitFor(() => q(`[data-plan-day-fold="${target}"]`)?.getAttribute('aria-expanded') === 'false', 'folded')
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
  await act(async () => { q(`[data-plan-item="${gym}"]`)!.dispatchEvent(new PointerEvent('pointerdown', init)) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 80 })) })
  await waitFor(() => q(`[data-plan-day-fold="${target}"]`)?.getAttribute('aria-expanded') === 'true', 'opens while it drags')
  document.elementFromPoint = () => q(`[data-plan-day="${target}"]`)
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 90 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: 90 })) })
  await waitFor(async () => (await db.tasks.get(gym))?.due?.date === target, 'moved')
  await waitFor(() => !!q(`[data-plan-day="${target}"] [data-plan-item="${gym}"]`), 'seen on its day')
  expect(q(`[data-plan-day-fold="${target}"]`)!.getAttribute('aria-expanded')).toBe('true')
  await page.unmount()
})

// PR 227 review: after a drop, only a goal that shows the dropped task, habit record or circle on that day reopens;
// a sync heading another goal, or arriving before the drop's write, opens nothing.
it('names only the goals that show a drop on its day', async () => {
  const { goalsShowingDrop, landingKey } = await import('./planLinked')
  const item = (id: string, day: string, series_id: string | null = null) => ({ day, task: { id, series_id } }) as never
  const goal = (goalId: string, items: never[], circles: never[] = []) => ({ goalId, items, circles, sector: [], kept: 0, counted: 0, pending: 0 })
  const date = '2026-02-10'
  const goals = [
    goal('wedding', [item('speech', date)]),
    goal('unrelated', [item('other', date)]),
    goal('fit', [item('occ-gym-0210', date, 'gym')]),
    goal('swim', [], [{ day: date, series: { id: 'gym' }, lineage: [] } as never]),
    // A monthly habit split on 1 February: a drop on the 10th plans the later piece.
    goal('split', [item('occ-read2-0210', date, 'read2')]),
    goal('elsewhere', [item('speech', '2026-02-11')]),
  ]
  expect(goalsShowingDrop(goals, { date, taskId: 'speech' })).toEqual(['wedding'])
  // A planned check-in moved: the landing watches its habit, so the new record (another id) counts, and the habit's circle.
  expect(goalsShowingDrop(goals, { date, taskId: landingKey({ id: 'occ-gym-0205', series_id: 'gym' }) })).toEqual(['fit', 'swim'])
  const { pieceOn } = await import('../../lib/goalPlanLinks')
  const read = { series: { id: 'read' }, lineage: [{ id: 'read', start: null }, { id: 'read2', start: '2026-02-01' }] } as never
  expect(goalsShowingDrop(goals, { date, taskId: pieceOn(read, date) })).toEqual(['split'])
  // Before the drop's write shows, nothing.
  expect(goalsShowingDrop([goals[1]], { date, taskId: 'speech' })).toEqual([])
  expect(goalsShowingDrop(goals, { date })).toEqual([])
})
