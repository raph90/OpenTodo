// @vitest-environment happy-dom
// Several activities at once, and no day totals under a grouped list (OpenSpec change activities-select).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dayTotals } from '../../../lib/activities'
import { createActivity, logActivity, logOneOff } from '../../../lib/activityActions'
import { db } from '../../../lib/db'
import { setDateTime } from '../../../lib/dates'
import { setHabitsOn } from '../../../lib/habitPrefs'
import { createLabel } from '../../../lib/labels'
import { resetDeviceId } from '../../../lib/ops'
import { createTrackerSection, setTrackerSection } from '../../../lib/trackerSections'
import { click, key, render, waitFor } from '../../../ui/test-utils'
import { categoryOptions } from '../../CategoryMenu'
import HabitsScreen, { storedHabitsTab } from '../HabitsScreen'

const today = '2026-12-16'
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 16, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  storedHabitsTab.set('habits')
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setHabitsOn(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const total = async (id: string) => dayTotals(id, await db.habitTallies.toArray()).get(today) ?? 0
const option = (text: string) => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes(text))
const openActions = async () => {
  const trigger = [...document.querySelectorAll<HTMLElement>('[data-selection-bar] button')].find((b) => b.textContent?.startsWith('Actions'))!
  await click(trigger)
}

it('grouped by section, the list is only its sections: logged activities are not listed again under Today or Yesterday', async () => {
  categoryOptions.activities.group.set('auto')
  const food = await createTrackerSection('activities', 'Food')
  const choc = await createActivity({ title: 'Chocolate', serving: 1, unit: '' })
  const water = await createActivity({ title: 'Water', serving: 1, unit: '' })
  await setTrackerSection('activities', choc, food)
  await logActivity(choc, undefined, { today })
  await logActivity(water, undefined, { today, date: '2026-12-15' })
  const r = await render(<HabitsScreen tab="activities" />)
  const groups = () => [...document.querySelectorAll<HTMLElement>('[data-activity-group]')].map((g) => g.getAttribute('aria-label'))
  await waitFor(() => q(`[data-activity-row="${choc}"] [data-activity-total="${choc}"]`)?.textContent === '1', "today's total in its row")
  expect(groups()).toEqual(['Food', 'No section'])
  // Each activity is listed once, in its section, with nothing else under the list.
  expect(document.querySelectorAll(`[data-activity-row="${choc}"]`)).toHaveLength(1)
  expect(document.querySelectorAll(`[data-activity-total="${choc}"]`)).toHaveLength(1)
  expect(q('[data-activity-day]')).toBeNull()
  expect(q('[data-activity-one-offs]')).toBeNull()
  await r.unmount()
})

it('one-offs logged today or yesterday are listed under One-offs, each correctable', async () => {
  await createActivity({ title: 'Water', serving: 1, unit: '' })
  await logOneOff({ title: 'Wedding', date: today, effects: [] }, { today })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-one-offs] [data-activity-day="${today}"]`), 'the one-off')
  await click(q(`[data-activity-one-offs] [data-activity-day="${today}"]`)!)
  await waitFor(() => !!q('[data-activity-date]:disabled'), 'the total editor')
  await r.unmount()
})

it('ticks activities and logs each one’s serving as one batch with one Undo', async () => {
  const choc = await createActivity({ title: 'Chocolate', serving: 20, unit: 'g' })
  const water = await createActivity({ title: 'Water', serving: 1, unit: '' })
  const tea = await createActivity({ title: 'Tea', serving: 1, unit: '' })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${choc}"]`), 'the list')
  const open = (id: string) => q<HTMLButtonElement>(`[data-activity-open="${id}"]`)!
  open(choc).focus()
  await key(open(choc), 'x')
  await key(open(choc), 'ArrowDown', { shiftKey: true })
  await waitFor(() => !!q('[data-selection-bar]'), 'the bar')
  // Rows are in the order made: Chocolate, Water, Tea.
  expect(document.querySelectorAll('[data-activity-row][data-ticked]')).toHaveLength(2)
  expect(q(`[data-activity-row="${tea}"][data-ticked]`)).toBeNull()
  await openActions()
  await click(q('[data-action="log"]')!)
  await waitFor(async () => (await total(choc)) === 20 && (await total(water)) === 1, 'both logged')
  expect(await total(tea)).toBe(0)
  const { bulkToast } = await import('../../bulk/toastStore')
  await waitFor(() => bulkToast()?.label === 'Logged 2 activities', 'one toast')
  await waitFor(() => !q('[data-selection-bar]'), 'the selection clears')
  await r.unmount()
})

it('moves ticked activities to a section, and labels them all', async () => {
  categoryOptions.activities.group.set('auto')
  const food = await createTrackerSection('activities', 'Food')
  const sweet = await createLabel({ name: 'Sweet' })
  const choc = await createActivity({ title: 'Chocolate', serving: 1, unit: '' })
  const cake = await createActivity({ title: 'Cake', serving: 1, unit: '' })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${choc}"]`), 'the list')
  // Select activities shows the boxes; a click then ticks instead of opening.
  await click(q('button[aria-label="More actions"]')!)
  await click(q('[data-activities-select]')!)
  await click(q(`[data-activity-open="${choc}"]`)!)
  await click(q(`[data-activity-open="${cake}"]`)!)
  expect(location.pathname).not.toContain(choc)
  expect(document.querySelectorAll('[data-activity-tick]')).toHaveLength(2)
  await openActions()
  await click(q('[data-action="section"]')!)
  await waitFor(() => !!option('Food'), 'the section picker')
  await click(option('Food')!)
  await waitFor(async () => (await db.tasks.get(choc))?.tracker_section_id === food && (await db.tasks.get(cake))?.tracker_section_id === food, 'moved')
  // Ticked again (the move cleared them), then labelled.
  await click(q('button[aria-label="More actions"]')!)
  await click(q('[data-activities-select-all]')!)
  await openActions()
  await click(q('[data-action="labels"]')!)
  await waitFor(() => !!option('Sweet'), 'the label picker')
  await click(option('Sweet')!)
  await waitFor(async () => (await db.tasks.get(choc))?.labels?.includes(sweet) === true && (await db.tasks.get(cake))?.labels?.includes(sweet) === true, 'labelled')
  await r.unmount()
})

it('a full right swipe selects an activity without logging it', async () => {
  const id = await createActivity({ title: 'Walk', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  const row = () => q(`[data-activity-row="${id}"]`)
  await waitFor(() => !!row(), 'activity')
  const event = (name: string, clientX: number) => new PointerEvent(name, { bubbles: true, clientX, clientY: 40, pointerType: 'touch', isPrimary: true, pointerId: 7 })
  row()!.dispatchEvent(event('pointerdown', 100))
  window.dispatchEvent(event('pointermove', 210))
  window.dispatchEvent(event('pointerup', 210))
  await waitFor(() => !!q('[data-selection-bar]'), 'selection bar')
  expect(row()?.hasAttribute('data-ticked')).toBe(true)
  expect(await total(id)).toBe(0)
  await r.unmount()
})
