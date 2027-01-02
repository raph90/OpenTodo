// @vitest-environment happy-dom
// The Activities tab, an activity's page, the chip row, "Log activity…" and the
// goal form's "From activities" (OpenSpec change activities, tasks 5.1-5.5).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dayTotals } from '../../../lib/activities'
import { addEffect, createActivity, deleteActivity, logActivity, updateActivity } from '../../../lib/activityActions'
import { db } from '../../../lib/db'
import { startTracking } from '../../../lib/timeEntries'
import { storeWorkspaces } from '../../../lib/workspaces'
import { setDateTime } from '../../../lib/dates'
import { setHabitsOn } from '../../../lib/habitPrefs'
import { loadHelp } from '../../../lib/help'
import { useHelpRequest } from '../../../lib/helpRequest'
import { createMeasure, deleteMeasure } from '../../../lib/measureActions'
import { createLabel } from '../../../lib/labels'
import { createTrackerSection, setTrackerSection } from '../../../lib/trackerSections'
import { createTask, mutate, resetDeviceId } from '../../../lib/ops'
import { addStatEffect, addStatHold, createStat, deleteStat } from '../../../lib/statActions'
import type { User } from '../../../lib/types'
import { click, key, render, type, waitFor } from '../../../ui/test-utils'
import { GoalForm } from '../../goals/GoalForm'
import { commands, type PaletteContext } from '../../palette/registry'
import HabitsScreen, { storedHabitsTab } from '../HabitsScreen'
import { ActivityForm } from './ActivityForm'
import { categoryOptions } from '../../CategoryMenu'
import LogActivityHost from './LogActivityHost'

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
const total = async (id: string, date = today) => dayTotals(id, await db.habitTallies.toArray()).get(date) ?? 0

it('switches to Activities, and the tab is remembered (5.1)', async () => {
  const r = await render(<HabitsScreen />)
  await waitFor(() => !!q('[data-segment="activities"]'), 'the switch')
  await click(q('[data-segment="activities"]')!)
  expect(storedHabitsTab.get()).toBe('activities')
  await r.unmount()
  const again = await render(<HabitsScreen />)
  await waitFor(() => !!q('[data-activities-page]'), 'the Activities tab')
  expect(q('[data-habits-page]')).toBeNull()
  await again.unmount()
})

async function logDefault(button: Element) {
  await click(button)
  await waitFor(() => !!q('[data-activity-log-save]'), 'log dialog')
  await click(q('[data-activity-log-save]')!)
  await waitFor(() => !q('[data-activity-log-save]'), 'log saved')
}

it('the plus asks for a day before writing and Cancel leaves history alone', async () => {
  const id = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-log]'), 'activity')
  await click(q('[data-activity-log]')!)
  expect(q<HTMLInputElement>('[data-activity-amount]')?.value).toBe('20')
  expect(q<HTMLInputElement>('[data-activity-date]')?.value).toBe(today)
  await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
  expect(await total(id)).toBe(0)
  await click(q('[data-activity-log]')!)
  await type(q<HTMLInputElement>('[data-activity-date]')!, '2026-12-15')
  await type(q<HTMLTextAreaElement>('[data-activity-note]')!, 'After lunch')
  await click(q('[data-activity-log-save]')!)
  await waitFor(async () => await total(id, '2026-12-15') === 20, 'yesterday only')
  expect(await total(id)).toBe(0)
  expect((await db.habitTallies.where('series_id').equals(id).first())?.note).toBe('After lunch')
  await r.unmount()
})

it('the plus offers the usual serving; right-click asks for an amount; a total is editable (5.2)', async () => {
  const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${choc}"]`), 'the row')
  await logDefault(q(`[data-activity-row="${choc}"] [data-activity-log]`)!)
  await waitFor(async () => (await total(choc)) === 20, 'one serving')
  await waitFor(() => q(`[data-activity-row="${choc}"] [data-activity-today]`)?.textContent === '20 g', 'today')
  q(`[data-activity-row="${choc}"] [data-activity-log]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  await waitFor(() => !!q('[data-activity-amount]'), 'the amount dialog')
  await type(q<HTMLInputElement>('[data-activity-amount]')!, '45')
  await click(q('[data-activity-log-save]')!)
  await waitFor(async () => (await total(choc)) === 65, 'logged 45')
  await waitFor(() => !q('[data-activity-log-save]'), 'log closed')
  // Today's total is corrected from its cell in the table (activities-select).
  await waitFor(() => q(`[data-activity-row="${choc}"] [data-activity-total="${choc}"]`)?.textContent === '65 g', 'today cell')
  await click(q(`[data-activity-row="${choc}"] [data-activity-total="${choc}"]`)!)
  await waitFor(() => !!q('[data-activity-date]:disabled'), 'total editor')
  await type(q<HTMLInputElement>('[data-activity-amount]')!, '30')
  await click(q('[data-activity-log-save]')!)
  await waitFor(async () => (await total(choc)) === 30, 'total set')
  await r.unmount()
})

it('search filters activities, best match first; Enter logs it; the + logs a result; Escape clears', async () => {
  const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
  const coffee = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const hot = await createActivity({ title: 'Hot chocolate', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-search]'), 'the search field')
  const field = q<HTMLInputElement>('[data-activity-search]')!
  await type(field, 'choc')
  await waitFor(() => document.querySelectorAll('[data-activity-row]').length === 2, 'two matches')
  const ids = () => [...document.querySelectorAll('[data-activity-row]')].map((el) => el.getAttribute('data-activity-row'))
  expect(ids()).toEqual([choc, hot])
  expect(q(`[data-activity-day]`)).toBeNull()
  await key(field, 'Enter')
  await waitFor(async () => (await total(choc)) === 20, 'Enter logged Chocolate')
  expect(field.value).toBe('')
  await type(field, 'cofe')
  await waitFor(() => ids().join() === coffee, 'fuzzy Coffee')
  await logDefault(q(`[data-activity-row="${coffee}"] [data-activity-log]`)!)
  await waitFor(async () => (await total(coffee)) === 1, 'the + logged Coffee')
  await key(field, 'Escape')
  await waitFor(() => ids().length === 3, 'all activities again')
  await type(field, 'zzz')
  await waitFor(() => !!q('[data-activity-no-match]'), 'no match')
  await key(field, 'Enter')
  expect(await total(choc)).toBe(20)
  await r.unmount()
})

it('creates an activity offline with a colour and icon and cancels an edit', async () => {
  const close = vi.fn()
  const r = await render(<ActivityForm opensPage={false} onClose={close} />)
  await type(q<HTMLInputElement>('[data-activity-title]')!, 'Read')
  await click(q('[data-habit-colour="#22c55e"]')!)
  await click(q('[data-habit-icon]')!)
  await waitFor(() => !!q('[data-icon-option="book-open"]'), 'icon choices')
  await click(q('[data-icon-option="book-open"]')!)
  await click(q('[data-activity-save]')!)
  await waitFor(() => close.mock.calls.length === 1, 'saved')
  await r.unmount()
  const [activity] = await db.tasks.toArray()
  expect(activity).toMatchObject({ habit_icon: 'book-open', habit_color: '#22c55e' })
  const edit = await render(<ActivityForm activity={activity} onClose={close} />)
  expect(q('[data-habit-icon]')?.dataset.habitIcon).toBe('book-open')
  expect(q('[data-habit-colour][aria-checked="true"]')?.dataset.habitColour).toBe('#22c55e')
  await click(q('[data-habit-colour=""]')!)
  await click([...document.querySelectorAll('[data-activity-form] button')].find(b => b.textContent === 'Cancel')!)
  expect(close).toHaveBeenCalledTimes(2)
  await edit.unmount()
  expect((await db.tasks.get(activity.id))?.habit_color).toBe('#22c55e')
})

it('resets just the colour while another device changes the icon', async () => {
  const id = await createActivity({ title: 'Read', unit: '', serving: 1, color: '#22c55e', icon: 'book-open' })
  const close = vi.fn()
  const r = await render(<ActivityForm activity={await db.tasks.get(id)} onClose={close} />)
  await click(q('[data-habit-colour=""]')!)
  await updateActivity(id, { icon: 'star' })
  await r.rerender(<ActivityForm activity={await db.tasks.get(id)} onClose={close} />)
  await click(q('[data-activity-save]')!)
  await waitFor(() => close.mock.calls.length === 1, 'saved')
  expect(await db.tasks.get(id)).toMatchObject({ habit_color: '', habit_icon: 'star' })
  await r.unmount()
})

it('logs a one-off with its effects: under One-offs and in the stat, in no list or picker', async () => {
  const pizza = await createActivity({ title: 'Pizza', serving: 1, unit: '' })
  const mood = await createStat({ title: 'Mood' })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${pizza}"]`), 'the list')
  await click(q('button[aria-label="More actions"]')!)
  await click(q('[data-log-one-off]')!)
  await type(q<HTMLInputElement>('[data-one-off-title]')!, 'Wedding')
  await type(q<HTMLInputElement>('[data-one-off-date]')!, '2026-12-15')
  const target = q<HTMLSelectElement>('[data-one-off-target]')!
  await act(async () => {
    target.value = `stat:${mood}`
    target.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await type(q<HTMLInputElement>('[data-one-off-amount]')!, '-6')
  await click(q('[data-one-off-save]')!)
  await waitFor(() => !q('[data-one-off]'), 'the dialog closes')
  const made = (await db.tasks.toArray()).find((x) => x.title === 'Wedding')!
  expect(made.habit_one_off).toBe(true)
  const effects = (await db.effects.toArray()).filter((e) => e.source_id === made.id)
  expect(effects.map((e) => [e.target_kind, e.target_id, e.amount])).toEqual([['stat', mood, -6]])
  expect(dayTotals(made.id, await db.habitTallies.toArray()).get('2026-12-15')).toBe(1)
  await waitFor(() => !!q(`[data-activity-one-offs] [data-activity-day="2026-12-15"][data-activity-total="${made.id}"]`), 'yesterday’s one-off')
  expect(q(`[data-activity-row="${made.id}"]`)).toBeNull()
  await r.unmount()
})

it('shows a one-off under One-offs when there are no other activities', async () => {
  const { logOneOff } = await import('../../../lib/activityActions')
  await logOneOff({ title: 'Wedding', date: today, effects: [] }, { today })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activities-help]'), 'the empty state')
  await waitFor(() => !!q(`[data-activity-one-offs] [data-activity-day="${today}"][data-activity-total]`), 'the one-off, today')
  await r.unmount()
})

it('an empty tab offers the guide (5.2)', async () => {
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activities-help]'), 'the guide link')
  await r.unmount()
})

async function chooseOrder(label: string) {
  await click(q('button[aria-label="More actions"]')!)
  const item = q(`[data-menu-label="${label}"]`)
  expect(item?.getAttribute('aria-checked')).toBe('false')
  await click(item!)
}

it('switches from the saved stat view to sorted categories without duplicating a log', async () => {
  localStorage.setItem('ot.activities.byStat', '1')
  const sport = await createLabel({ name: 'Sport' })
  const outside = await createLabel({ name: 'Outside' })
  const bike = await createActivity({ title: 'Bike', serving: 1, unit: '', labels: [sport] })
  const run = await createActivity({ title: 'Run', serving: 1, unit: '', labels: [sport, outside] })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-group][aria-label="No stat"]'), 'saved state')
  await chooseOrder('Group by label')
  await chooseOrder('Z–A')
  const rows = () => [...document.querySelectorAll<HTMLElement>('[data-activity-row]')].map((row) => row.dataset.activityRow)
  await waitFor(() => rows().length === 3, 'two categories')
  expect(rows()).toEqual([run, run, bike])
  const before = location.pathname
  await logDefault(q('[data-activity-log]')!)
  // Run sits under both labels: each of its rows shows the one log.
  await waitFor(() => document.querySelectorAll(`[data-activity-total="${run}"]`).length === 2, 'logged')
  expect([...document.querySelectorAll(`[data-activity-total="${run}"]`)].map((b) => b.textContent)).toEqual(['1', '1'])
  expect(await total(run)).toBe(1)
  expect(location.pathname).toBe(before)
  const second = document.querySelectorAll(`[data-activity-row="${run}"]`)[1]
  await click(second.querySelector('button[aria-label="Open Run"]')!)
  expect(location.pathname).toBe(`/habits/activities/${run}`)
  expect(await total(run)).toBe(1)
  await r.unmount()
})

it('grouped by label, an activity without a label sits under No label, last (group-by-label)', async () => {
  const sport = await createLabel({ name: 'Sport' })
  const bike = await createActivity({ title: 'Bike', serving: 1, unit: '', labels: [sport] })
  const water = await createActivity({ title: 'Water', serving: 1, unit: '' })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${water}"]`), 'the list')
  await chooseOrder('Group by label')
  const groups = () => [...document.querySelectorAll<HTMLElement>('[data-activity-group]')].map((g) => g.getAttribute('aria-label'))
  await waitFor(() => groups().length === 2, 'two groups')
  expect(groups()).toEqual(['Sport', 'No label'])
  expect(q('[data-activity-group][aria-label="No label"]')!.querySelector(`[data-activity-row="${water}"]`)).not.toBeNull()
  expect(q('[data-activity-group][aria-label="Sport"]')!.querySelector(`[data-activity-row="${bike}"]`)).not.toBeNull()
  await r.unmount()
})

it('groups by every affected stat, remembers the choice, and logs from either row without duplicating totals', async () => {
  const gym = await createActivity({ title: 'Gym', serving: 1, unit: '', icon: 'bike', color: '#22c55e' })
  const coffee = await createActivity({ title: '☕ Coffee', serving: 1, unit: '' })
  const weight = await createMeasure({ title: 'Weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'up' })
  const strength = await createStat({ title: 'Strength', kind: 'measured', measure_id: weight }, 1)
  const fitness = await createStat({ title: 'Fitness' }, 2)
  const source = { kind: 'activity', id: gym } as const
  await addStatHold(strength, source)
  await addStatEffect(fitness, source, { trigger: '', amount: -1 })
  await addStatEffect(fitness, source, { trigger: '', amount: 2 })
  const groups = () => [...document.querySelectorAll('section[data-activity-group]')].map((s) => [
    s.getAttribute('aria-label'), [...s.querySelectorAll('[data-activity-row]')].map((row) => row.getAttribute('data-activity-row')),
  ])
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${gym}"]`), 'the catalog')
  expect(groups()).toEqual([])
  await chooseOrder('Group by stat')
  await waitFor(() => groups().length === 3, 'stat groups')
  expect(groups()).toEqual([['Strength', [gym]], ['Fitness', [gym]], ['No stat', [coffee]]])
  for (const button of document.querySelectorAll<HTMLButtonElement>(`[data-activity-row="${gym}"] [data-activity-log]`)) await logDefault(button)
  await waitFor(() => [...document.querySelectorAll(`[data-activity-total="${gym}"]`)].map((b) => b.textContent).join() === '2,2', 'one daily total')
  expect(document.querySelectorAll(`[data-activity-total="${gym}"]`)).toHaveLength(2)
  const tiles = `[data-activity-row="${gym}"] [data-hue="green"] [data-icon="bike"]`
  await waitFor(() => document.querySelectorAll(tiles).length === 2, 'matching tiles in both groups')
  expect(q(`[data-activity-row="${coffee}"] [data-habit-tile]`)?.textContent).toBe('☕')
  await logDefault(q(`[data-activity-row="${coffee}"] [data-activity-log]`)!)
  await waitFor(() => !!q(`[data-activity-total="${coffee}"]`), 'coffee summary')
  expect(q(`[data-activity-total="${coffee}"]`)?.getAttribute('aria-label')).toBe('☕ Coffee today: 1')
  await r.unmount()
  const again = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => groups().length === 3, 'remembered groups')
  await deleteStat({ id: fitness, title: 'Fitness' })
  await waitFor(() => groups().length === 2, 'deleted stat hidden')
  expect(groups()).toEqual([['Strength', [gym]], ['No stat', [coffee]]])
  await chooseOrder('Ungrouped')
  expect(groups()).toEqual([])
  expect(document.querySelectorAll(`[data-activity-row="${gym}"]`)).toHaveLength(1)
  await again.unmount()
})

it('adds "+£14 Takeaway spend" on the page; a deleted target reads Deleted (5.3)', async () => {
  const takeaway = await createActivity({ title: 'Takeaway', unit: '', serving: 1 })
  const spend = await createMeasure({ title: 'Takeaway spend', unit: '£', kind: 'counted', format: 'number', places: 0, direction: 'down' })
  await createMeasure({ title: 'Weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'down' })
  const r = await render(<HabitsScreen activity={takeaway} />)
  await waitFor(() => !!q('[data-effect-target]'), 'the editor')
  const options = [...q<HTMLSelectElement>('[data-effect-target]')!.options].map((o) => o.textContent)
  expect(options).toEqual(['Choose a measure, goal or stat…', 'Takeaway spend'])
  const sel = q<HTMLSelectElement>('[data-effect-target]')!
  sel.value = `measure:${spend}`
  sel.dispatchEvent(new Event('change', { bubbles: true }))
  await type(q<HTMLInputElement>('[data-effect-new-amount]')!, '14')
  await click(q('[data-effect-add]')!)
  await waitFor(() => q('[data-effect-text]')?.textContent === 'Takeaway spend' && q<HTMLInputElement>('[data-effect] input')?.value === '14', 'the effect')
  await r.unmount()
  const tab = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => q(`[data-activity-row="${takeaway}"] [data-activity-effects]`)?.textContent === '+£14 Takeaway spend', 'the line')
  await deleteMeasure({ id: spend, title: 'Takeaway spend' })
  await waitFor(() => q(`[data-activity-row="${takeaway}"] [data-activity-effects]`)?.textContent === '+£14 Deleted', 'deleted target')
  await tab.unmount()
})

it('a cut effects line takes keyboard focus, so its whole text can be read (PR #156 review)', async () => {
  const takeaway = await createActivity({ title: 'Takeaway', serving: 1, unit: '' })
  const spend = await createMeasure({ title: 'Takeaway spend with a long name that the column cuts', unit: '£', kind: 'counted', format: 'number', places: 0, direction: 'down' })
  await addEffect(takeaway, { kind: 'measure', id: spend }, 14)
  // jsdom lays nothing out: every element reads as wider than its box, so the line is cut.
  const sw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get() { return 500 } })
  try {
    const tab = await render(<HabitsScreen tab="activities" />)
    await waitFor(() => !!q(`[data-activity-row="${takeaway}"] [data-effects-line]`), 'the effects column')
    expect(q(`[data-activity-row="${takeaway}"] [data-effects-line]`)!.getAttribute('tabindex')).toBe('0')
    await tab.unmount()
  } finally {
    if (sw) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', sw)
    else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth
  }
})

it('opens the activity from its title without logging a serving', async () => {
  const coffee = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-row]'), 'the row')
  const title = q('[data-activity-row] button')!
  expect(title.textContent).toContain('Coffee')
  await click(title)
  expect(location.pathname).toBe(`/habits/activities/${coffee}`)
  expect(await total(coffee)).toBe(0)
  await r.unmount()
})

it('a touch context menu on plus asks for an amount without also logging on release', async () => {
  const coffee = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-log]'), 'the plus')
  const plus = q('[data-activity-log]')!
  const touch = { pointerType: 'touch', bubbles: true }
  plus.dispatchEvent(new PointerEvent('pointerdown', touch))
  plus.dispatchEvent(new PointerEvent('contextmenu', touch))
  plus.dispatchEvent(new PointerEvent('pointerup', touch))
  await click(plus)
  await waitFor(() => !!q('[data-activity-amount]'), 'the amount dialog')
  expect(await total(coffee)).toBe(0)
  await r.unmount()
})

it.each([
  ['row', 'title'], ['row', 'plus'],
])('holding the activity %s %s without a context menu only asks for an amount', async (surface, control) => {
  const coffee = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  const selector = `[data-activity-${surface}="${coffee}"] [data-activity-${control === 'plus' ? 'log' : 'open'}]`
  await waitFor(() => !!q(selector), selector)
  const button = q(selector)!
  const before = location.href
  const touch = { pointerType: 'touch', bubbles: true }
  const now = Date.now()
  vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  try {
    button.dispatchEvent(new PointerEvent('pointerdown', touch))
    await act(async () => { vi.advanceTimersByTime(499) })
    expect(q('[data-activity-amount]')).toBeNull()
    await act(async () => { vi.advanceTimersByTime(1) })
    expect(q('[data-activity-amount]')).not.toBeNull()
    button.dispatchEvent(new PointerEvent('pointerup', touch))
  } finally {
    vi.useRealTimers()
    vi.useFakeTimers({ now, toFake: ['Date'] })
  }
  await click(button)
  expect(document.querySelectorAll('[data-activity-amount]')).toHaveLength(1)
  expect(location.href).toBe(before)
  expect(await total(coffee)).toBe(0)
  await r.unmount()
})

it('Shift+F10 on an activity title asks for an amount without navigating', async () => {
  const coffee = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('button[aria-label="Open Coffee"]'), 'the row')
  const before = location.pathname
  await key(q('button[aria-label="Open Coffee"]')!, 'F10', { shiftKey: true })
  await waitFor(() => !!q('[data-activity-amount]'), 'the amount dialog')
  expect(location.pathname).toBe(before)
  expect(await total(coffee)).toBe(0)
  await r.unmount()
})

it('the Habits screen shows no activity chips; activities live on their tab (habits-no-activity-chips)', async () => {
  await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  const r = await render(<HabitsScreen />)
  await waitFor(() => !!q('[data-habits-page]'), 'the Habits screen')
  expect(q('[data-activity-chips]')).toBeNull()
  expect(q('[data-activity-chip]')).toBeNull()
  await r.unmount()
})

it('"Log activity…" has no shortcut, logs "choc 45g" and names an ambiguous match (5.4)', async () => {
  const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
  const ctx: PaletteContext = { route: { view: 'inbox' }, user, today, list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false, habits: true }
  const cmd = commands(ctx).find((c) => c.id === 'activity:log')!
  expect(cmd.label).toBe('Log activity…')
  expect(cmd.shortcut).toBeUndefined()
  const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
  await createActivity({ title: 'Chores', unit: '', serving: 1 })
  const r = await render(<LogActivityHost />)
  await waitFor(() => !q<HTMLButtonElement>('[data-log-activity-form] button[type="submit"]')!.disabled || !!q('[data-log-activity-ready]'), 'loaded')
  await type(q<HTMLInputElement>('[data-log-activity-input]')!, 'ch 1')
  await click(q('[data-log-activity-form] button[type="submit"]')!)
  await waitFor(() => !!q('[data-log-activity-error]'), 'an error')
  expect(q('[data-log-activity-error]')!.textContent).toBe('More than one activity matches: Chocolate, Chores')
  await type(q<HTMLInputElement>('[data-log-activity-input]')!, 'choc 45g')
  await click(q('[data-log-activity-form] button[type="submit"]')!)
  await waitFor(async () => (await total(choc)) === 45, 'logged')
  await r.unmount()
})

it('creates "≤ 600 treat kcal a day" from Chocolate in the goal form (5.5)', async () => {
  const choc = await createActivity({ title: 'Chocolate', unit: 'g', serving: 20 })
  const tasks = await db.tasks.toArray()
  const r = await render(<GoalForm goals={[]} habits={tasks} today={today} onClose={() => {}} />)
  await type(q<HTMLInputElement>('[data-goal-title]')!, 'Treat kcal')
  const kind = q<HTMLSelectElement>('[data-goal-metric-kind]')!
  kind.value = 'average'
  kind.dispatchEvent(new Event('change', { bubbles: true }))
  await waitFor(() => !!q('[data-goal-average]'), 'average settings')
  await click(q('[data-segment="activities"]')!)
  const sel = q<HTMLSelectElement>('[data-goal-effect-activity]')!
  sel.value = choc
  sel.dispatchEvent(new Event('change', { bubbles: true }))
  await type(q<HTMLInputElement>('[data-goal-effect-amount]')!, '5.3')
  await click(q('[data-goal-effect-add]')!)
  await waitFor(() => !!q(`[data-goal-effect="${choc}"]`), 'the draft row')
  expect(await db.effects.count()).toBe(0)
  await click(q('[data-segment="below"]')!)
  await type(q<HTMLInputElement>('[data-goal-metric-start]')!, '1200')
  await type(q<HTMLInputElement>('[data-goal-metric-target]')!, '600')
  await click(q('[data-goal-save]')!)
  await waitFor(async () => (await db.goals.count()) === 1 && (await db.effects.count()) === 1, 'saved')
  const goal = (await db.goals.toArray())[0]
  expect(goal).toMatchObject({ metric_kind: 'average', metric_source: 'activities', metric_target: 600, metric_direction: 'below' })
  expect((await db.effects.toArray())[0]).toMatchObject({ source_id: choc, target_kind: 'goal', target_id: goal.id, amount: 5.3 })
  await r.unmount()
})

it("? on the Activities tab and an activity's page opens the Activities guide (7.1)", async () => {
  const { bundle } = await loadHelp()
  expect(bundle.screens.activities?.page).toBe('activities')
  let asked: string | undefined
  function Probe() { asked = useHelpRequest()?.screen; return null }
  const id = await createActivity({ title: 'Coffee', unit: '', serving: 1 })
  for (const ui of [<HabitsScreen key="tab" tab="activities" />, <HabitsScreen key="page" activity={id} />]) {
    asked = undefined
    const r = await render(<><Probe />{ui}</>)
    await waitFor(() => !!q('button[data-help-screen="activities"]'), 'the Help action')
    await click(q('button[data-help-screen="activities"]')!)
    await waitFor(() => asked === 'activities', 'the guide asked for')
    await r.unmount()
  }
})

it('shows the same day and amount in both maps and History after a correction', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5, color: '#22c55e' })
  await logActivity(run)
  await logActivity(run, { add: 3 })
  const r = await render(<HabitsScreen activity={run} />)
  const history = () => q(`[data-activity-history-day="${today}"]`)?.textContent
  await waitFor(() => !!history()?.includes('8 km'), 'two runs')
  const labels = () => Array.from(document.querySelectorAll(`[role="gridcell"][data-day="${today}"]`), el => el.getAttribute('aria-label'))
  expect(labels()).toEqual([expect.stringMatching(/16 Dec.*8 km/), expect.stringMatching(/16 Dec.*8 km/)])
  const cells = (date: string) => [...document.querySelectorAll<HTMLElement>(`[role="gridcell"][data-day="${date}"]`)]
  const hues = () => cells(today).map(cell => cell.closest<HTMLElement>('[data-hue]')?.dataset.hue)
  expect(hues()).toEqual(['green', 'green'])
  await updateActivity(run, { color: '#3b82f6' })
  await waitFor(() => hues().every(h => h === 'blue'), 'recoloured maps')
  expect(cells('2026-12-15').map(cell => cell.dataset.level)).toEqual(['0', '0'])
  await key(q('[aria-label="Year"] [role="gridcell"][tabindex="0"]')!, 'ArrowLeft')
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/15 Dec.*0 km/)
  await click(q(`[data-activity-history-day="${today}"]`)!)
  await waitFor(() => !!q('[data-activity-date]:disabled'), 'total editor')
  await type(q<HTMLInputElement>('[data-activity-amount]')!, '2')
  await click(q('[data-activity-log-save]')!)
  await waitFor(() => !!history()?.includes('2 km'), 'corrected total')
  expect(labels()).toEqual([expect.stringContaining('2 km'), expect.stringContaining('2 km')])
  expect(hues()).toEqual(['blue', 'blue'])
  await r.unmount()
})

it('keeps a note attached to its own addition in the activity history', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  const r = await render(<HabitsScreen activity={run} />)
  await waitFor(() => !!q('[data-activity-page-log]'), 'log button')
  for (const note of ['Morning loop', 'Evening hills']) {
    await click(q('[data-activity-page-log]')!)
    await waitFor(() => !!q('[data-activity-note]'), 'note editor')
    await type(q<HTMLTextAreaElement>('[data-activity-note]')!, note)
    await click(q('[data-activity-log-save]')!)
    await waitFor(() => !q('[data-activity-note]'), 'entry saved')
    await waitFor(() => !!q('[data-activity-history]')?.textContent?.includes(note), 'note in history')
  }
  expect(document.querySelectorAll('[data-activity-entry]')).toHaveLength(2)
  expect(await total(run)).toBe(10)
  await click(q('[data-activity-entry]')!)
  await type(q<HTMLInputElement>('[data-activity-amount]')!, '7')
  await type(q<HTMLTextAreaElement>('[data-activity-note]')!, 'With friends')
  await click(q('[data-activity-log-save]')!)
  await waitFor(async () => (await total(run)) === 12, 'corrected amount')
  await waitFor(() => !!q('[data-activity-history]')?.textContent?.includes('With friends'), 'corrected note')
  await click(q('[data-activity-entry]')!)
  await click(q('[data-activity-remove]')!)
  await waitFor(async () => (await total(run)) === 5, 'removed only this run')
  await r.unmount()
})

it('shows a day with one log as one row, which edits that log', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  await logActivity(run)
  const r = await render(<HabitsScreen activity={run} />)
  const rows = () => [...document.querySelectorAll('[data-activity-history] > li > *')]
  await waitFor(() => rows().length === 1, 'one row for the day')
  expect(rows()[0].textContent).toContain('5 km')
  expect(rows()[0].hasAttribute('data-activity-entry')).toBe(true)
  await click(rows()[0] as HTMLElement)
  await waitFor(() => !!q('[data-activity-remove]'), 'the log editor')
  await key(q('[data-activity-amount]')!, 'Escape')
  await waitFor(() => !q('[data-activity-remove]'), 'closed')
  await logActivity(run, { add: 3 })
  // Two logs: the day's total, then each log.
  await waitFor(() => rows().length === 3, 'the total and both logs')
  expect(rows()[0].textContent).toContain('8 km')
  await r.unmount()
})

it('keeps an oversized note open for correction', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  const r = await render(<HabitsScreen activity={run} />)
  await waitFor(() => !!q('[data-activity-page-log]'), 'log button')
  await click(q('[data-activity-page-log]')!)
  await waitFor(() => !!q('[data-activity-note]'), 'note editor')
  const note = '📝'.repeat(17000)
  await type(q<HTMLTextAreaElement>('[data-activity-note]')!, note)
  await click(q('[data-activity-log-save]')!)
  expect(q('[data-activity-log-form]')?.textContent).toContain('Shorten the note')
  expect(q<HTMLTextAreaElement>('[data-activity-note]')?.value).toBe(note)
  expect(await total(run)).toBe(0)
  await r.unmount()
})

it('times an activity instead of the running task without logging an amount or checking in', async () => {
  const task = await createTask({ title: 'Work' })
  const old = await startTracking(task, { now: Date.now() - 60000 })
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  const list = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[aria-label="Start tracking Run"]'), 'start action')
  await click(q('[aria-label="Start tracking Run"]')!)
  await waitFor(() => !!q('[aria-label="Stop tracking Run"]'), 'running activity')
  expect((await db.timeEntries.get(old))?.ended_at).toBe(Date.now())
  expect(await total(run)).toBe(0)
  await logDefault(q('[data-activity-log]')!)
  await waitFor(async () => await total(run) === 5, 'saving still logs')
  await list.unmount()
  vi.setSystemTime(Date.now() + 600000)
  const page = await render(<HabitsScreen activity={run} />)
  await waitFor(() => q('[data-time-toggle]')?.textContent === 'Stop tracking', 'stop action')
  await click(q('[data-time-toggle]')!)
  await waitFor(() => q('[data-time-toggle]')?.textContent === 'Start tracking', 'stopped')
  await click(q('[data-time-add-open]')!)
  await type(q<HTMLInputElement>('[data-time-duration]')!, '20m')
  await click(q('[data-time-add] [type="submit"]')!)
  await waitFor(() => q('[data-time-total]')?.textContent === 'Total 30m', 'manual plus timed duration')
  expect(await total(run)).toBe(5)
  expect(await db.habitInstances.count()).toBe(0)
  await page.unmount()
})

it('hides activity time controls when the workspace disables tracking', async () => {
  await storeWorkspaces([{ id: 'w', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: { 'time-tracking': false }, members: [], groups: [] }])
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  const list = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-log]'))
  expect(q('[aria-label="Start tracking Run"]')).toBeNull()
  await key(q('[data-activity-log]')!, 'F10', { shiftKey: true })
  await waitFor(() => !!q('[data-activity-amount]'), 'amount editor without tracking')
  expect(await total(run)).toBe(0)
  await list.unmount()
  const page = await render(<HabitsScreen activity={run} />)
  await waitFor(() => !!q('[data-activity-page-log]'))
  expect(q('[data-time-tab]')).toBeNull()
  await page.unmount()
})

it('stops only the deleted activity’s own timer and keeps the time', async () => {
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 5 })
  const swim = await createActivity({ title: 'Swim', unit: 'm', serving: 100 })
  const entry = await startTracking(run, { now: Date.now() - 60000 })
  await deleteActivity({ id: swim, title: 'Swim' })
  expect((await db.timeEntries.get(entry))?.ended_at).toBeNull()
  await deleteActivity({ id: run, title: 'Run' })
  expect(await db.timeEntries.get(entry)).toMatchObject({ ended_at: Date.now(), deleted_at: null })
})

it('lists activities as a table: today, this week, this month, trend, labels and effects, then + (activities-table)', async () => {
  const sport = await createLabel({ name: 'Sport' })
  const run = await createActivity({ title: 'Run', serving: 1, unit: 'km', labels: [sport] })
  for (const [date, n] of [[today, 2], ['2026-12-14', 3], ['2026-12-02', 4], ['2026-11-20', 5]] as const) await logActivity(run, { add: n }, { date, today })
  const r = await render(<HabitsScreen tab="activities" />)
  const row = () => q(`[data-activity-row="${run}"]`)
  await waitFor(() => row()?.querySelector('[data-activity-today]')?.textContent === '2 km', 'today')
  expect(row()!.tagName).toBe('TR')
  expect(row()!.querySelector('[data-activity-week]')!.textContent).toBe('5 km')
  expect(row()!.querySelector('[data-activity-month]')!.textContent).toBe('9 km')
  expect(row()!.querySelector('[data-activity-trend] [data-sparkline]')).not.toBeNull()
  expect(row()!.querySelector('[data-label-chips]')!.textContent).toContain('Sport')
  const heads = [...document.querySelectorAll('[data-activities-table] thead th')].map((th) => th.textContent)
  expect(heads).toEqual(['Activity', 'Today', 'Week', 'Month', 'Trend', 'Labels', 'Effects', 'Actions'])
  // The + is the row's last control, and the name opens the activity.
  const buttons = [...row()!.querySelectorAll('button')]
  expect(buttons.at(-1)!.hasAttribute('data-activity-log')).toBe(true)
  await click(row()!.querySelector<HTMLElement>('[data-activity-open]')!)
  expect(location.pathname).toBe(`/habits/activities/${run}`)
  await r.unmount()
})

it("a table row shows labels from any workspace, reads its trend, and keeps the name's room (activities-table)", async () => {
  await db.workspaces.bulkPut(['personal', 'other'].map((id) => ({
    id, name: id, icon: '', color: '', default: id === 'personal', role: 'owner' as const, ownerId: 'u1',
  })))
  const trail = 'trail-label'
  await mutate('label', trail, { name: 'Trail', workspace_id: 'other' })
  const run = await createActivity({ title: 'Run', serving: 1, unit: 'km', labels: [trail] })
  await logActivity(run, { add: 2 }, { date: today, today })
  const r = await render(<HabitsScreen tab="activities" />)
  const row = () => q(`[data-activity-row="${run}"]`)
  await waitFor(() => row()?.querySelector('[data-activity-today]')?.textContent === '2 km', 'the row')
  // The label lives in another workspace: still shown.
  await waitFor(() => !!row()!.querySelector('[data-label-chips]')?.textContent?.includes('Trail'), 'the label')
  // The sparkline is decorative; its weekly totals are read out.
  expect(row()!.querySelector('[data-activity-trend] .sr-only')!.textContent).toBe('Last 8 weeks: 0 km, 0 km, 0 km, 0 km, 0 km, 0 km, 0 km, 2 km')
  // Fixed columns stay within 48rem, so the name keeps 12rem where effects first show (60rem).
  const rem = [...document.querySelectorAll('[data-activities-table] thead th')]
    .map((th) => Number(/w-\[([\d.]+)rem\]/.exec(th.className)?.[1] ?? 0)).reduce((a, b) => a + b, 0)
  expect(rem).toBeLessThanOrEqual(48)
  expect(document.querySelector('[data-activities-table] thead th:nth-child(7)')!.className).toContain('@min-[60rem]/activities:table-cell')
  await r.unmount()
})

it('groups by section once one exists: empty sections show, Add section and the section menu work (tracker-sections)', async () => {
  categoryOptions.activities.group.set('auto')
  const food = await createTrackerSection('activities', 'Food')
  await createTrackerSection('activities', 'Sport')
  const choc = await createActivity({ title: 'Chocolate', serving: 1, unit: '' })
  const water = await createActivity({ title: 'Water', serving: 1, unit: '' })
  await setTrackerSection('activities', choc, food)
  const r = await render(<HabitsScreen tab="activities" />)
  const groups = () => [...document.querySelectorAll<HTMLElement>('[data-activity-group]')].map((g) => g.getAttribute('aria-label'))
  await waitFor(() => groups().length === 3, 'grouped by section without asking')
  expect(groups()).toEqual(['Food', 'Sport', 'No section'])
  expect(q('[data-activity-group][aria-label="Food"]')!.querySelector(`[data-activity-row="${choc}"]`)).not.toBeNull()
  expect(q('[data-activity-group][aria-label="Sport"]')!.querySelector('[data-activity-row]')).toBeNull()
  expect(q('[data-activity-group][aria-label="No section"]')!.querySelector(`[data-activity-row="${water}"]`)).not.toBeNull()
  // Add section: a name, then Enter.
  await click(q('[data-add-tracker-section]')!)
  await type(q<HTMLInputElement>('[data-tracker-section-name]')!, 'Drinks')
  await key(q('[data-tracker-section-name]')!, 'Enter')
  await waitFor(() => groups().includes('Drinks'), 'the new section')
  expect(groups()).toEqual(['Food', 'Sport', 'Drinks', 'No section'])
  // Its menu moves it up, and deletes a section, its activities moving to No section.
  await click(q('button[aria-label="Section menu for Drinks"]')!)
  await click(q('[data-menu-label="Move up"]')!)
  await waitFor(() => groups()[1] === 'Drinks', 'moved up')
  await click(q('button[aria-label="Section menu for Food"]')!)
  await click(q('[data-menu-label="Delete section"]')!)
  await waitFor(() => !groups().includes('Food'), 'deleted')
  expect(q('[data-activity-group][aria-label="No section"]')!.querySelector(`[data-activity-row="${choc}"]`)).not.toBeNull()
  // The menu says how it is grouped, and Ungrouped stays chosen.
  await click(q('button[aria-label="More actions"]')!)
  await waitFor(() => q('[data-menu-label="Group by section"]')?.getAttribute('aria-checked') === 'true', 'section preference loaded')
  await click(q('[data-menu-label="Ungrouped"]')!)
  await waitFor(() => groups().length === 0, 'ungrouped')
  await r.unmount()
})

it('grouped, the column names stand once above the sections, each heading counts its rows, and Today shows a dash when nothing is logged (stats-activities-polish)', async () => {
  categoryOptions.activities.group.set('auto')
  const food = await createTrackerSection('activities', 'Food')
  const choc = await createActivity({ title: 'Chocolate', serving: 1, unit: '' })
  await createActivity({ title: 'Water', serving: 1, unit: '' })
  await setTrackerSection('activities', choc, food)
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => document.querySelectorAll('[data-activity-group] [data-activity-row]').length === 2, 'both sections')
  // One header, before the first section, naming the columns on screen.
  const columns = document.querySelectorAll<HTMLElement>('[data-activities-columns]')
  expect(columns).toHaveLength(1)
  const names = [...columns[0].querySelectorAll<HTMLElement>('thead th')]
  expect(names.map((th) => th.textContent)).toEqual(['Activity', 'Today', 'Week', 'Month', 'Trend', 'Labels', 'Effects', 'Actions'])
  for (const th of names.slice(1, 7)) expect(th.className).not.toMatch(/\bsr-only\b|\bh-0\b/)
  expect(columns[0].compareDocumentPosition(q('[data-activity-group]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  // Shown at the rows' container width, not the window's, and placed under the page's sticky header (PR 190 review).
  const sticky = columns[0].closest<HTMLElement>('.sticky')!
  expect(sticky.className).not.toMatch(/max-sm:hidden/)
  expect(sticky.className).toContain('@container/activities')
  expect(columns[0].parentElement!.className).toContain('@min-[30rem]/activities:block')
  expect(sticky.style.top).toBe('0px')
  // Counts are read as items, not "open tasks" (PR 190 follow-up).
  expect([...document.querySelectorAll('[data-activity-group]')].map((g) => g.querySelector('[data-group-count] .sr-only')?.textContent)).toEqual(['1 item', '1 item'])
  for (const group of document.querySelectorAll<HTMLElement>('[data-activity-group]')) {
    // Each section's table still names its columns for a screen reader, at no height.
    const table = group.querySelector('[data-activities-table]')!
    expect([...table.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Activity', 'Today', 'Week', 'Month', 'Trend', 'Labels', 'Effects', 'Actions'])
    for (const th of table.querySelectorAll<HTMLElement>('thead th')) expect(th.className).toMatch(/\bh-0\b/)
    expect(group.firstElementChild!.textContent).toContain('1')
    for (const td of table.querySelectorAll('[data-activity-today]')) expect(td.textContent).toBe('–')
  }
  await r.unmount()
})

it('on a phone a row is its whole name and a menu that logs, asks for an amount and schedules (stats-activities-polish)', async () => {
  const choc = await createActivity({ title: 'Evening walk around the park with the dog before dinner', unit: 'g', serving: 20 })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q(`[data-activity-row="${choc}"]`), 'the row')
  const row = q(`[data-activity-row="${choc}"]`)!
  // The name wraps on a phone and is cut only from 30rem; the menu shows only below it, the buttons only from it.
  const name = [...row.querySelectorAll<HTMLElement>('span')].find((x) => x.textContent?.startsWith('Evening walk around the park with the dog before dinner') && x.className.includes('font-medium'))!
  expect(name.className).toMatch(/\bbreak-words\b/)
  expect(name.className).toContain('@min-[30rem]/activities:truncate')
  const trigger = row.querySelector<HTMLElement>('[aria-label="Actions for Evening walk around the park with the dog before dinner"]')!
  expect(trigger.closest('span')!.className).toContain('@min-[30rem]/activities:hidden')
  expect(row.querySelector('[data-activity-log]')!.closest('.hidden')!.className).toContain('@min-[30rem]/activities:flex')
  await click(trigger)
  await waitFor(() => !!q('[data-menu-label="Log 20 g"]'), 'menu')
  expect(!!q('[data-menu-label="Log an amount…"]') && !!q('[data-menu-label="Schedule a task"]')).toBe(true)
  await click(q('[data-menu-label="Log 20 g"]')!)
  await waitFor(async () => (await total(choc)) === 20, 'logged from the menu')
  await r.unmount()
})

it("an activity's form puts it in a section (tracker-sections)", async () => {
  const food = await createTrackerSection('activities', 'Food')
  const choc = await createActivity({ title: 'Chocolate', serving: 1, unit: '' })
  const r = await render(<ActivityForm activity={(await db.tasks.get(choc))!} onClose={() => {}} />)
  await waitFor(() => !!q('[data-tracker-section-field]'), 'the Section field')
  const field = q<HTMLSelectElement>('[data-tracker-section-field]')!
  await act(async () => { field.value = food; field.dispatchEvent(new Event('change', { bubbles: true })) })
  await click(q('[data-activity-save]')!)
  await waitFor(async () => (await db.tasks.get(choc))?.tracker_section_id === food, 'saved')
  await r.unmount()
})

it('keeps its sections and Add section with no activity yet, and a name stops at 140 characters (tracker-sections)', async () => {
  categoryOptions.activities.group.set('auto')
  await createTrackerSection('activities', 'Morning')
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-group][aria-label="Morning"]'), 'the empty section')
  expect(q('[data-add-tracker-section]')).not.toBeNull()
  await click(q('[data-add-tracker-section]')!)
  expect(q<HTMLInputElement>('[data-tracker-section-name]')!.maxLength).toBe(140)
  await r.unmount()
})

it("keeps a section another device set while the activity's form is open (PR 165 review)", async () => {
  const food = await createTrackerSection('activities', 'Food')
  const sport = await createTrackerSection('activities', 'Sport')
  const id = await createActivity({ title: 'Run', unit: '', serving: 1 })
  await setTrackerSection('activities', id, food)
  const close = vi.fn()
  const r = await render(<ActivityForm activity={await db.tasks.get(id)} onClose={close} />)
  await setTrackerSection('activities', id, sport)
  await r.rerender(<ActivityForm activity={await db.tasks.get(id)} onClose={close} />)
  await click(q('[data-activity-save]')!)
  await waitFor(() => close.mock.calls.length === 1, 'saved')
  expect((await db.tasks.get(id))!.tracker_section_id).toBe(sport)
  await r.unmount()
})

it('grouped by label, a heading reads its count as items, not open tasks (PR 190 follow-up)', async () => {
  categoryOptions.activities.group.set('category')
  const sport = await createLabel({ name: 'Sport' })
  await createActivity({ title: 'Bike', serving: 1, unit: '', labels: [sport] })
  await createActivity({ title: 'Run', serving: 1, unit: '', labels: [sport] })
  const r = await render(<HabitsScreen tab="activities" />)
  await waitFor(() => !!q('[data-activity-group][aria-label="Sport"] [data-group-count]'), 'the Sport heading')
  expect(q('[data-activity-group][aria-label="Sport"] [data-group-count] .sr-only')!.textContent).toBe('2 items')
  await r.unmount()
})

it('the sticky column names sit below a sticky page header and paint its bottom margin above them (PR 190 follow-up)', async () => {
  categoryOptions.activities.group.set('category')
  const sport = await createLabel({ name: 'Sport' })
  await createActivity({ title: 'Bike', serving: 1, unit: '', labels: [sport] })
  // The page header as the app styles it while it sticks: 8 px of margin under it.
  const style = document.head.appendChild(document.createElement('style'))
  style.textContent = '[data-page-header] { position: sticky; top: 0px; margin-bottom: 8px; }'
  try {
    const r = await render(<HabitsScreen tab="activities" />)
    await waitFor(() => !!q('[data-activities-columns]'), 'the column names')
    const sticky = q('[data-activities-columns]')!.closest<HTMLElement>('.sticky')!
    await waitFor(() => sticky.style.getPropertyValue('--below-head-gap') === '8px', 'the header\'s margin')
    expect(parseFloat(sticky.style.top)).toBeGreaterThanOrEqual(8)
    // The band paints a strip of that height, on the page surface, right above the names.
    const band = q('[data-activities-columns-band]')!.className.split(/\s+/)
    for (const c of ['before:absolute', 'before:bottom-full', 'before:inset-x-0', 'before:h-(--below-head-gap)', 'before:bg-surface']) expect(band).toContain(c)
    await r.unmount()
  } finally { style.remove() }
})
