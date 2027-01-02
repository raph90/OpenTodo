// @vitest-environment happy-dom
// New board on Filters → Boards (OpenSpec change rule-boards, task 3.5): the
// chooser between an empty board and the Eisenhower matrix template.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { favouritesOf, isFavourite } from '../lib/favourites'
import { createTask, resetDeviceId } from '../lib/ops'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, key, render, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { ViewsView } from './ViewsPage'
import { SavedViewRoute } from './SavedViewView'
import { FilterView } from './FilterView'
import { createActivity, deleteActivity } from '../lib/activityActions'
import { setHabitsOn } from '../lib/habitPrefs'
import { createHabit } from '../lib/habitActions'
import { createView, setPanels, updateView } from '../lib/views'
import { addDaysISO, logicalToday } from '../lib/dates'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  history.replaceState(null, '', '/views')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!
const nameInput = () => document.querySelector<HTMLInputElement>('input[aria-label="Dashboard name"]')

it('creates a view with only cards from the keyboard, without showing all tasks', async () => {
  await setHabitsOn(true)
  await createActivity({ title: 'Ride', unit: 'km', serving: 5 })
  await createTask({ title: 'Book hotel' })
  const r = await render(<FilterView />)
  await click(button('Cards'))
  const picker = () => document.querySelector<HTMLInputElement>('[role="combobox"][aria-label="Add card"]')
  await waitFor(() => !!picker(), 'card picker')
  await act(async () => picker()!.focus())
  await key(picker()!, 'Enter')
  await waitFor(() => !!document.querySelector('select[aria-label="Action for Ride"]'), 'selected card')
  expect(r.container.textContent).not.toContain('Book hotel')
  await click(button('Save as view'))
  await type(document.querySelector<HTMLInputElement>('[aria-label="View name"]')!, 'Training')
  await click(button('Save view'))
  await waitFor(async () => (await db.views.count()) === 1)
  const [view] = await db.views.toArray()
  expect(view.query).toBe('')
  expect(view.cards?.[0]).toContain(':open:activity:')
  expect(await db.habitTallies.count()).toBe(0)
  await r.unmount()
})

it.each(['list', 'dashboard'] as const)('changes and reorders individual cards in a %s without logging', async (kind) => {
  await setHabitsOn(true)
  const ride = await createActivity({ title: 'Ride', unit: 'km', serving: 5 })
  const run = await createActivity({ title: 'Run', unit: 'km', serving: 1 })
  const id = await createView({ name: 'Exercise', kind, cards: [`a:open:activity:${ride}`, `b:open:activity:${run}`] })
  const r = await render(<SavedViewRoute id={id} />)
  const q = (label: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
  await waitFor(() => !!q('Menu for view Exercise'))
  await click(q('Menu for view Exercise')!)
  const menu = () => [...document.querySelectorAll('[role^="menuitem"]')].find((el) => el.textContent?.includes(kind === 'list' ? 'Cards' : 'Arrange'))
  await waitFor(() => !!menu(), 'edit cards')
  await click(menu()!)
  await waitFor(() => !!q('Action for Ride'))
  await act(async () => {
    q('Action for Ride')!.value = 'log'
    q('Action for Ride')!.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await waitFor(() => q('Action for Ride')?.value === 'log')
  await click(q('Move Run earlier')!)
  await waitFor(async () => (await db.views.get(id))?.cards?.[0] === `b:open:activity:${run}`)
  expect((await db.views.get(id))?.cards?.[1]).toBe(`a:log:activity:${ride}`)
  await click(q('Remove Run')!)
  await waitFor(() => !q('Remove Run'))
  expect(q('Remove Ride')?.disabled).toBe(kind === 'list')
  expect(await db.habitTallies.count()).toBe(0)
  await r.unmount()
})

it('overrides an activity panel without adding a panel and restores the default after removal', async () => {
  await setHabitsOn(true)
  const activity = await createActivity({ title: 'Ride', unit: 'km', serving: 5 })
  const id = await createView({ name: 'Exercise', kind: 'dashboard' })
  const ref = `activity:${activity}`
  await setPanels(id, [ref])
  await updateView(id, { cards: [`panel:log:${ref}`] })
  const r = await render(<SavedViewRoute id={id} />)
  const logButton = () => r.container.querySelector<HTMLButtonElement>('[aria-label="Log Ride"]')
  await waitFor(() => !!logButton())
  expect(r.container.querySelectorAll('[data-panel-index]')).toHaveLength(1)
  await act(async () => logButton()!.focus())
  await key(logButton()!, 'Tab')
  expect(document.activeElement).toBe(logButton())
  await click(logButton()!)
  await waitFor(() => !!document.querySelector('[data-activity-amount]'))
  await click(button('Cancel'))
  await r.unmount()
  await setPanels(id, [])
  await setPanels(id, [ref])
  expect((await db.views.get(id))?.cards).toEqual([])
  expect(await db.habitTallies.count()).toBe(0)
})

it.each(['list', 'dashboard'] as const)('records amounts today and yesterday with only a habit card in a %s', async (kind) => {
  await setHabitsOn(true)
  const today = logicalToday(), yesterday = addDaysISO(today, -1)
  const habit = await createHabit({ title: 'Water', rule: 'every day', part: null, tiny: '', anchor: '', historyStart: yesterday,
    amount: { goal: 8, unit: 'cups', step: 1, ask: true } })
  const id = await createView({ name: 'Drinks', kind, cards: [`water:check:habit:${habit!.id}`] })
  const r = await render(<SavedViewRoute id={id} />)
  const q = (selector: string) => document.querySelector<HTMLInputElement>(selector)
  const log = () => q('[aria-label="Log amount: Water"]')
  await waitFor(() => !!log())
  for (const [date, count] of [[today, 2], [yesterday, 3]] as const) {
    await type(q('[aria-label="Day for Water"]')!, date)
    await click(log()!)
    await waitFor(() => !!q('[data-habit-set-amount]'), 'amount dialog')
    await type(q('[data-habit-set-amount]')!, String(count))
    await click(q('[data-habit-amount-save]')!)
    await waitFor(() => !q('[data-habit-set-amount]'))
    expect((await db.habitTallies.toArray()).find((row) => row.date === date)?.count).toBe(count)
  }
  await r.unmount()
})

it.each(['list', 'dashboard'] as const)('opens the shared log dialog on a %s without navigating or changing the habit date', async (kind) => {
  await setHabitsOn(true)
  const activity = await createActivity({ title: 'Ride', unit: 'km', serving: 5 })
  const today = logicalToday()
  const habit = await createHabit({ title: 'Check tyres', rule: 'every day', part: null, tiny: '', anchor: '', historyStart: addDaysISO(today, -1) })
  const id = await createView({ name: 'Exercise', kind, cards: [`one:log:activity:${activity}`, `two:check:habit:${habit!.id}`] })
  const r = await render(<SavedViewRoute id={id} />)
  const q = (selector: string) => document.querySelector<HTMLInputElement>(selector)
  await waitFor(() => !!q('[aria-label="Log Ride"]'))
  expect(q('[data-empty-state="saved-view"]')).toBeNull()
  expect(q('[aria-label="Open details for Ride"]')).not.toBeNull()
  await click(q('[aria-label="Log Ride"]')!)
  await waitFor(() => !!q('[data-activity-amount]'))
  expect(q('[data-activity-amount]')?.value).toBe('5')
  await click(button('Cancel'))
  expect(await db.habitTallies.count()).toBe(0)
  await click(q('[aria-label="Log Ride"]')!)
  await waitFor(() => !!q('[data-activity-date]'))
  const yesterday = addDaysISO(today, -1)
  await type(q('[data-activity-date]')!, yesterday)
  await type(q('[data-activity-amount]')!, '7')
  await click(q('[data-activity-log-save]')!)
  await waitFor(async () => (await db.habitTallies.count()) === 1)
  expect((await db.habitTallies.toArray())[0]).toMatchObject({ date: yesterday, count: 7 })
  expect(q('[aria-label="Day for Check tyres"]')?.value).toBe(today)
  await click(q('[aria-label="Check in Check tyres"]')!)
  await waitFor(() => q('[aria-label="Check in Check tyres"]')?.getAttribute('aria-pressed') === 'true')
  await click(q('[aria-label="Check in Check tyres"]')!)
  await waitFor(() => q('[aria-label="Check in Check tyres"]')?.getAttribute('aria-pressed') === 'false')
  expect(await db.habitTallies.count()).toBe(1)
  await type(q('[aria-label="Day for Check tyres"]')!, yesterday)
  await click(q('[aria-label="Check in Check tyres"]')!)
  await waitFor(() => q('[aria-label="Check in Check tyres"]')?.getAttribute('aria-pressed') === 'true')
  await act(async () => { await deleteActivity({ id: activity, title: 'Ride' }) })
  await waitFor(() => !q('[aria-label="Log Ride"]'))
  expect(r.container.textContent).not.toContain('Ride')
  await r.unmount()
})

async function choose(id: string) {
  await click(button('New dashboard'))
  await waitFor(() => !!document.querySelector('[data-testid="new-board"]'))
  const options = [...document.querySelectorAll('[data-board-choice]')].map((e) => e.getAttribute('data-board-choice'))
  expect(options).toEqual(['empty', 'eisenhower', 'week-ahead'])
  await click(document.querySelector(`[data-board-choice="${id}"] input`)!)
  await click(button('Next'))
  await waitFor(() => !!nameInput())
}

describe('New board chooser', () => {
  it('an empty board as before (spec "Empty board as before")', async () => {
    await render(<ViewsView />)
    await choose('empty')
    expect(nameInput()!.value).toBe('')
    await type(nameInput()!, 'Morning')
    await click(button('Create'))
    await waitFor(async () => (await db.views.count()) === 1)
    const [v] = await db.views.toArray()
    expect(v).toMatchObject({ name: 'Morning', kind: 'dashboard', panels: [] })
    await waitFor(() => location.pathname === `/views/${v.id}`)
  })

  it('the Eisenhower matrix: four unpinned filters, one pinned board (spec "Create the matrix")', async () => {
    await render(<ViewsView />)
    await choose('eisenhower')
    expect(nameInput()!.value).toBe('Eisenhower')
    await click(button('Create'))
    await waitFor(async () => (await db.views.count()) === 5)
    const views = await db.views.toArray()
    const board = views.find((v) => v.kind === 'dashboard')!
    expect(board).toMatchObject({ name: 'Eisenhower', pinned: true })
    expect(board.panels.map((id) => views.find((v) => v.id === id)!.name)).toEqual(['Urgent and important', 'Important, not urgent', 'Urgent, not important', 'Neither'])
    expect(views.filter((v) => v.kind === 'list').every((v) => !v.pinned)).toBe(true)
    expect(favouritesOf(await db.userPrefs.get(USER_PREFS_ID), { projects: [], labels: [], views }).map((f) => f.id)).toEqual([board.id])
    await waitFor(() => location.pathname === `/views/${board.id}`)
  })
})

describe('Built-in views (fewer-destinations D2)', () => {
  it('each row has the saved views’ slots: its count and a menu that pins it (menus-one-order); the header has no count', async () => {
    await createTask({ title: 'Learn the cello', start: 'someday' })
    const r = await render(<ViewsView />)
    const row = (id: string) => r.container.querySelector(`[data-builtin-view="${id}"]`)
    await waitFor(() => row('someday')?.querySelector('[data-builtin-count]')?.textContent === '1', 'the Someday count')
    expect(row('waiting')?.querySelector('[data-builtin-count]')?.textContent).toBe('0')
    expect(row('someday')?.querySelector('button[aria-label="Pin Someday"]')).toBeNull()
    const menu = row('someday')?.querySelector<HTMLButtonElement>('button[aria-label="Menu for view Someday"]')
    expect(menu).not.toBeNull()
    await click(menu!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Pin to sidebar')), 'Pin to sidebar in the menu')
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((e) => e.textContent?.includes('Pin to sidebar'))!)
    await waitFor(async () => isFavourite(await db.userPrefs.get(USER_PREFS_ID), 'list', 'someday'), 'Someday pinned')
    expect(r.container.querySelector('[data-page-meta]')).toBeNull()
    await r.unmount()
  })
})
