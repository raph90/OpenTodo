// @vitest-environment happy-dom
// An untimed habit in the calendar (OpenSpec change today-habit-deck, task 3.2): placed today,
// its block moves again for today only; the habit itself stays untimed.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { instanceId, movedTimes, placementsToday } from '../lib/habitInstances'
import { placeHabit } from '../lib/habitInstanceActions'
import { getTask } from '../lib/localData'
import { occurrenceId } from '../lib/ids'
import { createSlot } from '../lib/slots'
import { createTask, resetDeviceId, updateTask } from '../lib/ops'
import { click, key, minWidthPx, render, waitFor } from '../ui/test-utils'
import { DEFAULT_SCALE } from '../lib/gridScale'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'
import { estimateFocus } from './signals'
import { resetTaskPage } from './taskPage.testkit'
import { TaskPage } from './TaskPage'
import { navigate, parseRoute } from './router'

const DAY = '2026-10-14'
const y = (minutes: number) => minutes * DEFAULT_SCALE

beforeEach(async () => {
  resetTaskPage()
  estimateFocus.take()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetPanel()
})

function layout(start: number, length: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
    if (this.hasAttribute('data-block')) return box(y(start), y(length))
    return box(0, y(24 * 60))
  })
  document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${DAY}"]`)!
}

async function drag(el: Element, fromY: number, toY: number) {
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
  await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: fromY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: fromY + 6 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: toY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: toY })) })
}

describe('an untimed habit in the calendar', () => {
  async function placed(date = '2026-10-13') {
    const id = await createTask({ title: 'Journal', due: { date }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    await placeHabit(id, '10:00', { today: DAY })
    return id
  }

  it('nudges the selected Week placement into a slot without moving the earlier series row', async () => {
    const id = await placed()
    await createSlot({ title: 'Morning', date: DAY, start: '10:30', minutes: 90 })
    const r = await render(<CalendarView mode="week" />)
    const block = () => r.container.querySelector(`[data-drop-day="${DAY}"] [data-block="${id}"]`)
    await waitFor(() => !!block(), 'today’s placement')
    const earlier = () => r.container.querySelector(`[data-lane-task="${id}"]`)
    expect(earlier()).not.toBeNull()
    await click(block()!)
    await key(document.body, 'ArrowRight')
    await key(document.body, 'k')
    await key(document.body, 'j')
    await key(document.body, 'ArrowDown')
    await key(document.body, 'ArrowDown')
    await waitFor(async () => movedTimes(await db.habitInstances.toArray(), DAY)(id, '') === '10:30', 'both nudges')
    await waitFor(() => !!r.container.querySelector(`[data-slot-habit="${id}"]`), 'the placement inside the slot')
    expect((await getTask(id))?.due).toEqual({ date: '2026-10-13' })
    expect(await db.tasks.where('series_id').equals(id).count()).toBe(0)
    await click(earlier()!)
    await key(document.body, 'ArrowLeft')
    await waitFor(async () => (await getTask(id))?.due?.date === '2026-10-12', 'the selected series row moves')
    expect(movedTimes(await db.habitInstances.toArray(), DAY)(id, '')).toBe('10:30')
    await r.unmount()
  })

  it('a selected placement hidden by the Show menu no longer moves with the arrows', async () => {
    const { calendarHidden } = await import('../lib/calendarShow')
    const id = await placed(DAY)
    const r = await render(<CalendarView mode="day" />)
    const block = () => r.container.querySelector(`[data-block="${id}"]`)
    await waitFor(() => !!block())
    await click(block()!)
    await act(async () => { calendarHidden.set(new Set(['habits'])) })
    await waitFor(() => !block(), 'the habit hidden')
    await key(document.body, 'ArrowDown')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- it proves that nothing is written, and no event marks "no write"
    await new Promise((done) => setTimeout(done, 100))
    expect(movedTimes(await db.habitInstances.toArray(), DAY)(id, '')).toBe('10:00')
    await act(async () => { calendarHidden.set(new Set()) })
    await r.unmount()
  })

  it('checks in a placed habit with c', async () => {
    const id = await placed(DAY)
    const r = await render(<CalendarView mode="day" />)
    const block = () => r.container.querySelector(`[data-block="${id}"]`)
    await waitFor(() => !!block())
    await click(block()!)
    await key(document.body, 'c')
    await waitFor(async () => !!(await getTask(occurrenceId(id, DAY)))?.completed_at, 'today checked in')
    await r.unmount()
  })

  it.each([
    ['day', 'Close'], ['day', 'Back'], ['day', 'Escape'],
    ['week', 'Close'], ['week', 'Back'], ['week', 'Escape'],
  ] as const)('returns to %s on %s after e edits a placed habit’s estimate', async (mode, exit) => {
    const id = await placed()
    navigate({ view: mode, date: DAY })
    const r = await render(<CalendarView mode={mode} />)
    const block = () => r.container.querySelector(`[data-block="${id}"]`)
    await waitFor(() => !!block())
    await click(block()!)
    await key(document.body, 'p')
    await key(document.body, 'e')
    const route = parseRoute(location.pathname + location.search)
    expect(route).toEqual({ view: 'task', id, asTask: true })
    await r.unmount()
    const page = await render(<TaskPage id={id} asTask />)
    const preset = () => document.querySelector('[data-estimate-preset="60"]')
    await waitFor(() => !!preset(), 'the estimate editor')
    await click(preset()!)
    await waitFor(async () => (await getTask(id))?.estimate_minutes === 60, 'the saved estimate')
    expect((await getTask(id))?.due).toEqual({ date: '2026-10-13' })
    await key(preset()!, 'Escape')
    await waitFor(() => !preset(), 'the estimate editor closes')
    if (exit === 'Close') await click(page.container.querySelector('[data-task-close]')!)
    else if (exit === 'Back') await act(async () => history.back())
    else await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/${mode}/${DAY}`, 'the original calendar date')
    await page.unmount()
  })

  it('lets a viewer open a placement but not change it with keys or the menu', async () => {
    const id = await placed()
    await updateTask(id, { project_id: 'shared' })
    await db.memberships.put({ projectId: 'shared', role: 'viewer', ownerId: 'owner', members: [] })
    const r = await render(<CalendarView mode="day" />)
    const block = () => r.container.querySelector(`[data-block="${id}"]`)
    await waitFor(() => !!block())
    await click(block()!)
    await key(document.body, 'ArrowDown')
    await key(document.body, 'ArrowRight')
    await key(document.body, 'e')
    await key(document.body, 'c')
    expect(estimateFocus.take()).toBeNull()
    await key(block()!, 'F10', { shiftKey: true })
    await waitFor(() => !!document.querySelector('[data-occurrence-action="open"]'))
    expect(document.querySelector('[data-occurrence-action="move"]')).toBeNull()
    expect(document.querySelector('[data-occurrence-action="done"]')).toBeNull()
    expect(movedTimes(await db.habitInstances.toArray(), DAY)(id, '')).toBe('10:00')
    expect((await getTask(id))?.due).toEqual({ date: '2026-10-13' })
    await r.unmount()
  })

  it('drags the placement from the overlap list into a slot only on its displayed day', async () => {
    const id = await placed()
    for (let i = 0; i < 4; i++) await createTask({ title: `Meeting ${i}`, due: { date: DAY, time: '09:45' }, estimate_minutes: 60 })
    const slot = await createSlot({ title: 'Lunch', date: DAY, start: '12:00', minutes: 60 })
    const r = await render(<CalendarView mode="week" />)
    const overflow = () => r.container.querySelector(`[data-drop-day="${DAY}"] [data-overflow]`)
    await waitFor(() => !!overflow(), 'the overlap')
    await click(overflow()!)
    const row = [...r.container.querySelectorAll('[data-drag-id="calendar-overflow-task"]')].find(el => el.textContent?.includes('Journal'))!
    layout(600, 30)
    document.elementFromPoint = () => r.container.querySelector('[data-drop-day="2026-10-15"]')
    await drag(row, y(600), y(720))
    document.elementFromPoint = () => r.container.querySelector(`[data-drop-slot="${slot.id}"]`)
    await drag(row, y(600), y(750))
    await waitFor(() => !!r.container.querySelector(`[data-slot-habit="${id}"]`), 'the placement inside the slot')
    expect(movedTimes(await db.habitInstances.toArray(), DAY)(id, '')).toBe('12:30')
    expect((await getTask(id))?.due).toEqual({ date: '2026-10-13' })
    expect(await db.tasks.where('series_id').equals(id).count()).toBe(0)
    await r.unmount()
  })

  it.each([DAY, '2026-10-13', '2026-10-10'])('moves a placed block due %s into a slot without changing the habit or adding an exception', async due => {
    const id = await createTask({ title: 'Journal', due: { date: due }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    await placeHabit(id, '10:00', { today: DAY })
    const slot = await createSlot({ title: 'Afternoon', date: DAY, start: '12:30', minutes: 90 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null, 'the placed block')
    layout(10 * 60, 30)
    await drag(r.container.querySelector(`[data-block="${id}"]`)!, y(10 * 60 + 10), y(11 * 60 + 10))
    await waitFor(async () => movedTimes(await db.habitInstances.toArray(), DAY)(id, '') === '11:00', 'moved on the grid')
    vi.restoreAllMocks()
    layout(11 * 60, 30)
    document.elementFromPoint = () => r.container.querySelector(`[data-drop-slot="${slot.id}"]`)
    await drag(r.container.querySelector(`[data-block="${id}"]`)!, y(11 * 60 + 10), y(13 * 60 + 10))
    await waitFor(async () => movedTimes(await db.habitInstances.toArray(), DAY)(id, '') === '13:00', 'moved for today')
    expect((await getTask(id))?.due).toEqual({ date: due })
    await waitFor(() => !!r.container.querySelector(`[data-slot-habit="${id}"]`), 'the placement inside the slot')
    expect(r.container.querySelector(`[data-block="${id}"], [data-projected^="proj:${id}:${DAY}"]`)).toBeNull()
    expect((await db.tasks.toArray()).filter(task => task.series_id === id)).toHaveLength(0)
    await r.unmount()
  })
})

describe('an amount habit placed several times a day (calendar-habit-placements)', () => {
  const blockOf = (id: string, key: string) => `[data-block="${instanceId(id, DAY, key)}"]`
  const times = async (id: string) => placementsToday(id, await db.habitInstances.toArray(), DAY, 3).map((p) => p.record.moved_to)

  it('keeps one row while a placement is left, a block for each, each moving on its own', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1, habit_unit: 'glasses' })
    const r = await render(<CalendarView mode="day" />)
    const row = () => r.container.querySelectorAll(`[data-lane-task="${id}"]`)
    await waitFor(() => row().length === 1, 'the row to schedule')
    layout(0, 30)
    await drag(row()[0], y(0), y(9 * 60))
    await waitFor(() => !!r.container.querySelector(blockOf(id, '')), 'the first block')
    expect(row()).toHaveLength(1)
    await drag(row()[0], y(0), y(13 * 60))
    await waitFor(() => !!r.container.querySelector(blockOf(id, '#2')), 'the second block')
    expect(row()).toHaveLength(1)
    expect(await times(id)).toEqual(['09:00', '13:00'])
    vi.restoreAllMocks()
    layout(13 * 60, 30)
    await drag(r.container.querySelector(blockOf(id, '#2'))!, y(13 * 60 + 10), y(14 * 60 + 10))
    await waitFor(async () => (await times(id))[1] === '14:00', 'the second block moved')
    expect((await times(id))[0]).toBe('09:00')
    vi.restoreAllMocks()
    layout(0, 30)
    await drag(row()[0], y(0), y(17 * 60))
    await waitFor(() => !!r.container.querySelector(blockOf(id, '#3')), 'the third block')
    await waitFor(() => row().length === 0, 'the row leaves once every placement is made')
    expect((await getTask(id))?.due).toEqual({ date: DAY })
    await r.unmount()
  })

  it('an overdue habit\'s row, today\'s projection, places each drag and leaves after the last (PR 222 review)', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: '2026-10-13' }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
    const r = await render(<CalendarView mode="day" />)
    const row = () => r.container.querySelector(`[data-projected="proj:${id}:${DAY}"]`)
    await waitFor(() => !!row(), 'today\'s row')
    layout(0, 30)
    for (const [k, at] of [['', 9], ['#2', 13], ['#3', 17]] as const) {
      await drag(row()!, y(0), y(at * 60))
      await waitFor(() => !!r.container.querySelector(blockOf(id, k)), `placement ${k || 'one'}`)
    }
    await waitFor(() => !row(), 'the row leaves once every placement is made')
    expect(await times(id)).toEqual(['09:00', '13:00', '17:00'])
    expect((await getTask(id))?.due).toEqual({ date: '2026-10-13' })
    await r.unmount()
  })

  it('a placement being dragged shows its label with the habit\'s title (PR 222 review)', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
    await placeHabit(id, '09:00', { today: DAY })
    await placeHabit(id, '13:00', { today: DAY })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector(blockOf(id, '#2')), 'the second block')
    layout(13 * 60, 30)
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50 }
    const el = r.container.querySelector(blockOf(id, '#2'))!
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: y(13 * 60 + 10) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(13 * 60 + 16) })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: y(15 * 60 + 10) })) })
    await waitFor(() => !!document.querySelector('[data-drag-label]'), 'the ghost')
    expect(document.querySelector('[data-drag-label]')!.textContent).toContain('Drink water')
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: y(15 * 60 + 10) })) })
    await waitFor(async () => (await times(id))[1] === '15:00', 'moved')
    await r.unmount()
  })

  it('two placements in one slot are rows of their own, each moving its own record (PR 222 review)', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
    await createSlot({ title: 'Afternoon', date: DAY, start: '12:00', minutes: 180 })
    await placeHabit(id, '12:30', { today: DAY })
    await placeHabit(id, '13:30', { today: DAY })
    const r = await render(<CalendarView mode="day" />)
    const rowOf = (k: string) => r.container.querySelector(`[data-slot-habit="${instanceId(id, DAY, k)}"]`)
    await waitFor(() => !!rowOf('') && !!rowOf('#2'), 'both placements in the slot')
    layout(13 * 60 + 30, 30)
    document.elementFromPoint = () => r.container.querySelector<HTMLElement>(`[data-drop-day="${DAY}"]`)!
    await drag(rowOf('#2')!, y(13 * 60 + 40), y(16 * 60 + 40))
    await waitFor(async () => (await times(id))[1] === '16:45', 'the second placement moved out')
    expect((await times(id))[0]).toBe('12:30')
    expect(await times(id)).toHaveLength(2)
    await r.unmount()
  })

  it('its row still drags to another day in Week (PR 222 review)', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
    const r = await render(<CalendarView mode="week" />)
    const row = () => r.container.querySelector(`[data-lane-task="${id}"]`)
    await waitFor(() => !!row(), 'the row')
    layout(0, 30)
    document.elementFromPoint = () => r.container.querySelector<HTMLElement>('[data-drop-day="2026-10-15"]')!
    await drag(row()!, y(0), y(10 * 60))
    await waitFor(async () => (await getTask(id))?.due?.date === '2026-10-15', 'moved to tomorrow')
    expect(await times(id)).toEqual([])
    await r.unmount()
  })

  it('its row dropped on a slot\'s time places it there, not the series into the slot (PR 222 review)', async () => {
    const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
    const slot = await createSlot({ title: 'Afternoon', date: DAY, start: '12:00', minutes: 120 })
    const r = await render(<CalendarView mode="day" />)
    const row = () => r.container.querySelector(`[data-lane-task="${id}"]`)
    await waitFor(() => !!row(), 'the row')
    layout(0, 30)
    document.elementFromPoint = () => r.container.querySelector<HTMLElement>(`[data-drop-slot="${slot.id}"]`)!
    await drag(row()!, y(0), y(12 * 60 + 30))
    await waitFor(async () => (await times(id)).length === 1, 'a placement')
    expect(row()).not.toBeNull()
    await r.unmount()
  })

  it('the narrow Week agenda keys each placement by its record, not its series (PR 222 review)', async () => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 390, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const id = await createTask({ title: 'Drink water', due: { date: DAY }, recurrence: 'every day' })
      await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1 })
      for (const at of ['09:00', '13:00', '17:00']) await placeHabit(id, at, { today: DAY })
      const r = await render(<CalendarView mode="week" />)
      await waitFor(() => r.container.querySelectorAll(`[data-week-agenda] [data-agenda-task="${id}"]`).length === 3, 'three rows')
      expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('same key'))).toEqual([])
      await r.unmount()
    } finally { window.matchMedia = original }
  })

  it('a habit placed once a day still turns its row into its block', async () => {
    const id = await createTask({ title: 'Read', due: { date: DAY }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector(`[data-lane-task="${id}"]`), 'the row')
    layout(0, 30)
    await drag(r.container.querySelector(`[data-lane-task="${id}"]`)!, y(0), y(20 * 60))
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'its block')
    expect(r.container.querySelector(`[data-lane-task="${id}"]`)).toBeNull()
    await r.unmount()
  })
})
