// @vitest-environment happy-dom
// The Stats tab, a stat's page and stats in the activity effects editor (OpenSpec change stats, 3.1-3.4).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createActivity, logActivity } from '../../lib/activityActions'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import { setHabitsOn } from '../../lib/habitPrefs'
import { loadHelp } from '../../lib/help'
import { useHelpRequest } from '../../lib/helpRequest'
import { mutate, resetDeviceId } from '../../lib/ops'
import { addStatEffect, createStat } from '../../lib/statActions'
import { click, render, type, waitFor } from '../../ui/test-utils'
import HabitsScreen from '../habits/HabitsScreen'
import GoalsScreen from './GoalsScreen'
import { storedPeriod } from './MeasuresTab'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 1, 1, 12, 0)) // Sunday 1 February 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
  await setHabitsOn(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const choose = async (sel: string, value: string) => {
  const el = q<HTMLSelectElement>(sel)!
  el.value = value
  el.dispatchEvent(new Event('change', { bubbles: true }))
  await waitFor(() => el.value === value, sel)
}
const jan = (day: number) => new Date(2026, 0, day, 12, 0).getTime()

it('switches to Stats, remembers it, and shares the period with Measures (3.1)', async () => {
  storedPeriod.set(1)
  const r = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-segment="stats"]'), 'the switch')
  await click(q('[data-segment="stats"]')!)
  await waitFor(() => !!q('[data-stats-page]'), 'the Stats tab')
  await r.unmount()
  const again = await render(<GoalsScreen />)
  await waitFor(() => !!q('[data-stats-page]'), 'Stats after a reload')
  await again.unmount()
  const measures = await render(<GoalsScreen tab="measures" />)
  await waitFor(() => !!q('[data-measures-page]'), 'Measures')
  expect(storedPeriod.get()).toBe(1)
  await measures.unmount()
})

it('lists Nutrition Good +4 and Focus Bad (3.2)', async () => {
  const salad = await createActivity({ title: 'Salad', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition', baseline: 58 }, jan(30))
  const focus = await createStat({ title: 'Focus', baseline: 38 }, jan(30) + 1)
  await addStatEffect(nutrition, { kind: 'activity', id: salad }, { trigger: '', amount: 4 })
  await logActivity(salad)
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => q(`[data-stat-row="${nutrition}"] [data-stat-level]`)?.textContent === '62', 'Nutrition 62')
  const row = q(`[data-stat-row="${nutrition}"]`)!
  expect(row.querySelector('[data-stat-band]')!.textContent).toBe('Good')
  expect(row.querySelector('[data-stat-change]')!.textContent).toContain('+4')
  expect(q(`[data-stat-row="${focus}"] [data-stat-band]`)!.textContent).toBe('Bad')
  expect(q(`[data-stat-row="${focus}"] [data-stat-change]`)).toBeNull()
  expect([...document.querySelectorAll('[data-stat-row]')].map((el) => el.getAttribute('data-stat-row'))).toEqual([nutrition, focus])
  await r.unmount()
})

it('shows one line and the guide on an empty tab (3.2)', async () => {
  const r = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => !!q('[data-stats-page] [data-empty-state], [data-stats-page] button'), 'the empty state')
  expect([...document.querySelectorAll('button')].some((b) => b.textContent === 'How stats work')).toBe(true)
  await r.unmount()
})

it('a stat\'s page: Friday Pizza ×2 −6, and adds "#admin late −1, cap −5" (3.3)', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  await addStatEffect(nutrition, { kind: 'activity', id: pizza }, { trigger: '', amount: -3 })
  await logActivity(pizza, { add: 2 }, { date: '2026-01-30' })
  await mutate('label', 'admin', { name: 'admin', color: '#888888', position: 1, created_at: 1, deleted_at: null })
  const r = await render(<GoalsScreen tab="stats" stat={nutrition} />)
  await waitFor(() => !!q('[data-stat-day="2026-01-30"]'), 'Friday')
  const friday = q('[data-stat-day="2026-01-30"]')!.querySelectorAll('span')
  expect([...friday].map((s) => s.textContent)).toEqual(['30 Jan', 'Pizza ×2', '−6'])
  expect(q('[data-stat-drift]')).not.toBeNull()
  expect(q('[data-goal-band]')).not.toBeNull()
  await choose('[data-effect-source]', 'label:admin')
  await choose('[data-effect-trigger]', 'overdue')
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '-1')
  await type(q<HTMLInputElement>('[data-effect-cap]')!, '-5')
  await click(q('[data-effect-add]')!)
  await waitFor(() => [...document.querySelectorAll('[data-effect-text]')].some((el) => el.textContent === '#admin · late · a task a day, cap −5'), 'the effect')
  await r.unmount()
})

it('an activity moves a stat: −3 Nutrition on Pizza, then one logged (3.4)', async () => {
  const pizza = await createActivity({ title: 'Pizza', unit: '', serving: 1 })
  const nutrition = await createStat({ title: 'Nutrition' }, jan(20))
  const r = await render(<HabitsScreen activity={pizza} />)
  await waitFor(() => !!q(`[data-effect-target] option[value="stat:${nutrition}"]`), 'the stat in the picker')
  await choose('[data-effect-target]', `stat:${nutrition}`)
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '-3')
  await click(q('[data-effect-add]')!)
  await waitFor(() => q('[data-effect-text]')?.textContent === 'Nutrition', 'the effect')
  await r.unmount()
  await logActivity(pizza)
  const tab = await render(<GoalsScreen tab="stats" />)
  await waitFor(() => q(`[data-stat-row="${nutrition}"] [data-stat-level]`)?.textContent === '47', 'Nutrition 47')
  await tab.unmount()
})

it('opens the Stats guide from the tab and from a stat\'s page (5.1)', async () => {
  const { bundle } = await loadHelp()
  expect(bundle.screens['goals/stats']?.page).toBe('stats')
  let asked: string | undefined
  function Probe() { asked = useHelpRequest()?.screen; return null }
  const id = await createStat({ title: 'Focus' })
  for (const ui of [<GoalsScreen key="tab" tab="stats" />, <GoalsScreen key="page" tab="stats" stat={id} />]) {
    asked = undefined
    const r = await render(<><Probe />{ui}</>)
    await waitFor(() => !!q('button[data-help-screen="goals/stats"]'), 'the Help action')
    await click(q('button[data-help-screen="goals/stats"]')!)
    await waitFor(() => asked === 'goals/stats', 'the guide asked for')
    await r.unmount()
  }
})
