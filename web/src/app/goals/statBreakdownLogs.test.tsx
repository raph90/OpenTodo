// @vitest-environment happy-dom
// A stat's Breakdown opens its sources and an activity's logs (OpenSpec change stat-breakdown-logs).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createActivity, logActivity } from '../../lib/activityActions'
import { previewLink, saveLink } from '../../lib/activityLinkActions'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import { setHabitsOn } from '../../lib/habitPrefs'
import { occurrenceId } from '../../lib/ids'
import { mutate, resetDeviceId } from '../../lib/ops'
import { addStatEffect, createStat } from '../../lib/statActions'
import { click, render, waitFor } from '../../ui/test-utils'
import GoalsScreen from './GoalsScreen'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 1, 1, 12, 0)) // Sunday 1 February 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  history.replaceState(null, '', '/goals/stats')
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
  await setHabitsOn(true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const jan = (day: number) => new Date(2026, 0, day, 12, 0).getTime()

it('an activity\'s row on a day unfolds to its logs, a log opens to edit, and the activity opens', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  await logActivity(pizza, undefined, { date: '2026-01-30', note: 'Lunch' })
  await logActivity(pizza, undefined, { date: '2026-01-30', note: 'Dinner' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  const row = '[data-period-day="2026-01-30"] [data-period-part-toggle]'
  await waitFor(() => !!q(row), 'the day\'s row')
  expect(q('[data-period-logs]')).toBeNull()
  await click(q(row)!)
  const logs = [...document.querySelectorAll<HTMLElement>('[data-period-log]')]
  expect(logs.map((l) => l.textContent?.includes('Dinner') ? 'Dinner' : l.textContent?.includes('Lunch') ? 'Lunch' : '')).toEqual(['Dinner', 'Lunch'])
  await click(logs[1])
  await waitFor(() => !!q('[data-activity-log-form]'), 'the log opened for editing')
  expect(q<HTMLTextAreaElement>('[data-activity-note]')!.value).toBe('Lunch')
  await r.unmount()
})

it('the activity opens from its unfolded row', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  await logActivity(pizza, undefined, { date: '2026-01-30' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-part-toggle]'), 'the row')
  await click(q('[data-period-part-toggle]')!)
  await click(q('[data-period-open-source]')!)
  await waitFor(() => location.pathname === `/habits/activities/${pizza}`, 'the activity\'s page')
  await r.unmount()
})

it('a habit\'s row opens the habit', async () => {
  const date = '2026-02-01'
  await mutate('task', 'walk', { title: 'Walk', habit: true, recurrence: 'every day', due: { date: '2026-02-02' }, created_at: Date.now() })
  const id = await createStat({ title: 'Fitness', baseline: 60 })
  await addStatEffect(id, { kind: 'habit', id: 'walk' }, { trigger: 'done', amount: 4 })
  await mutate('task', occurrenceId('walk', date), { series_id: 'walk', due: { date }, completed_at: Date.now() })
  const r = await render(<GoalsScreen tab="stats" stat={id} />)
  await waitFor(() => !!q('[data-period-source]'), 'the habit\'s row')
  expect(q('[data-period-source]')!.textContent).toBe('Walk done+4')
  await click(q('[data-period-source]')!)
  await waitFor(() => location.pathname === '/habits/walk', 'the habit\'s page')
  await r.unmount()
})

it('a linked activity\'s share is listed under it and opens the log it comes from', async () => {
  const cake = await createActivity({ title: 'Cake', unit: 'g', serving: 1 })
  const sugar = await createActivity({ title: 'Sugar', unit: 'g', serving: 1 })
  await saveLink((await previewLink({ source: cake, target: sugar, amount: 1 }))!, {})
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: sugar }, { trigger: '', amount: -1 })
  await logActivity(cake, { add: 30 }, { date: '2026-01-30', note: 'Birthday' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  const row = '[data-period-day="2026-01-30"] [data-period-part-toggle]'
  await waitFor(() => !!q(row), 'Sugar\'s row')
  await click(q(row)!)
  expect(document.querySelectorAll('[data-period-log]')).toHaveLength(1)
  // The share reads its time and note from the Cake log it comes from.
  expect(q('[data-period-log]')!.textContent).toContain('Birthday')
  expect(q('[data-period-log]')!.textContent).not.toContain('Earlier log')
  await click(q('[data-period-log]')!)
  await waitFor(() => !!q('[data-activity-log-form]'), 'the log opened')
  expect(q<HTMLTextAreaElement>('[data-activity-note]')!.value).toBe('Birthday')
  await r.unmount()
})

it('a one-off activity\'s row lists its logs but has no page to open', async () => {
  const snack = await createActivity({ title: 'Street food', unit: '', serving: 1 })
  await mutate('task', snack, { habit_one_off: true })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: snack }, { trigger: '', amount: -2 })
  await logActivity(snack, undefined, { date: '2026-01-30' })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-period-part-toggle]'), 'the row')
  await click(q('[data-period-part-toggle]')!)
  expect(document.querySelectorAll('[data-period-log]')).toHaveLength(1)
  expect(q('[data-period-open-source]')).toBeNull()
  await r.unmount()
})

it('a measured activity stat\'s day unfolds to its logs and opens the activity', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const stat = await createStat({ title: 'Takeaways', kind: 'measured', activity_id: pizza, window_days: 14, rate_period: 'week', zero: 7, hundred: 0 })
  await logActivity(pizza, undefined, { date: '2026-01-30', note: 'Friday night' })
  const r = await render(<GoalsScreen tab="stats" stat={stat} />)
  const row = '[data-reading-date="2026-01-30"] [data-period-part-toggle]'
  await waitFor(() => !!q(row), 'the day\'s row')
  await click(q(row)!)
  expect(q('[data-period-log]')!.textContent).toContain('Friday night')
  expect(q('[data-period-open-source]')).not.toBeNull()
  await click(q('[data-period-log]')!)
  await waitFor(() => !!q('[data-activity-log-form]'), 'the log opened')
  await r.unmount()
})
