// @vitest-environment happy-dom
// The week board, its tiles and the habit's dashboard (OpenSpec change habits-board,
// tasks 2.1 and 3.1).
import { touchHabit } from '../../lib/habitTouched'
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { refreshViewerZone, setDateTime } from '../../lib/dates'
import { platform } from '../../lib/platform'
import { stripHabits } from './TodayStrip'
import { setPastDay } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { instanceId } from '../../lib/habitInstances'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { act } from 'react'
import { click, key, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { HabitPage } from './HabitPage'
import HabitsScreen from './HabitsScreen'

let width = 1280
const original = window.matchMedia
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0)) // Wednesday 11 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  width = 1280
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width') ? minWidthPx(q) <= width : false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); refreshViewerZone(); window.matchMedia = original; resetPanel() })

async function habit(title: string, rule: string, due: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const cell = (id: string, date: string) => document.querySelector<HTMLElement>(`[data-board-row="${id}"] [data-board-cell="${date}"]`)

describe('the week board', () => {
  it('shows the New York day on the board, Today strip and progress tile', async () => {
    vi.setSystemTime(new Date(2026, 9, 18, 12))
    const zone = vi.spyOn(platform.timeZone, 'current').mockReturnValue('America/New_York')
    refreshViewerZone()
    const today = '2026-10-18'
    const id = await habit('Read', 'every day', today, { due: { date: '2026-10-19', time: '01:00', tz: 'UTC' } })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(id, today), 'the board')
    expect(stripHabits(await db.tasks.toArray(), today)[0]?.kept).toBe(false)
    await click(cell(id, today)!)
    await waitFor(() => cell(id, today)?.dataset.state === 'done', 'local day checked')
    expect(document.querySelector('[data-tile="today"] [data-tile-value]')?.textContent).toBe('1 of 1')
    expect(stripHabits(await db.tasks.toArray(), today)[0]?.kept).toBe(true)
    zone.mockReturnValue('UTC')
    await act(async () => { refreshViewerZone() })
    expect(cell(id, today)?.dataset.state).not.toBe('done')
    await r.unmount()
  })

  it.each([1280, 390])('Shift+Space in the habit menu logs the tiny version at %i px', async (viewport) => {
    width = viewport
    const read = await habit('Read', 'every day', '2026-11-11', { habit_tiny: 'One page' })
    const r = await render(<HabitsScreen />)
    const trigger = () => document.querySelector<HTMLElement>(`[data-habit-row="${read}"] [aria-haspopup="menu"]`)
    await waitFor(() => !!trigger(), 'the habit menu trigger')
    await click(trigger()!)
    await waitFor(() => document.activeElement?.getAttribute('data-action') === 'done', 'Check in has focus')
    await key(document.activeElement!, ' ', { shiftKey: true })
    await waitFor(async () => (await db.tasks.get(occurrenceId(read, '2026-11-11')))?.tiny === true, 'the tiny check-in')
    expect((await db.tasks.get(read))!.due?.date).toBe('2026-11-12')
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
    const day = () => document.querySelector(`[data-habit-row="${read}"] [data-state="tiny"]`)
    await waitFor(() => !!day(), 'the tiny day mark')
    await r.unmount()
  })

  it('shows the tiles and seven days; today checks in and takes back; yesterday is set and cleared without moving the habit', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-09')
    await completeTask(stretch, { today: '2026-11-09' })
    await updateTask(stretch, { due: { date: '2026-11-11' } }) // the 10th missed
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-09')
    await completeTask(run, { today: '2026-11-09' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-11'), 'the board')
    expect(document.querySelector('[data-habits-page]')!.getAttribute('data-page-body')).toBe('wide')
    expect([...document.querySelectorAll('[data-board-day]')].map((d) => d.getAttribute('data-board-day'))).toEqual(
      ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'])
    expect(document.querySelector('[data-tile="today"] [data-tile-value]')!.textContent).toBe('0 of 2')
    expect(document.querySelector('[data-tile="streak"] [data-tile-value]')!.textContent).toBe('1 day')
    // Run does not repeat on Tuesday: a dot, not a control.
    expect(cell(run, '2026-11-10')!.tagName).toBe('SPAN')
    // Yesterday's missed Stretch becomes done, without moving the habit; a second click clears it.
    expect(cell(stretch, '2026-11-10')!.dataset.state).toBe('missed')
    await click(cell(stretch, '2026-11-10')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-10')))?.completed_at, 'yesterday done')
    await waitFor(() => cell(stretch, '2026-11-10')!.dataset.state === 'done', 'filled')
    expect((await db.tasks.get(stretch))!.due?.date).toBe('2026-11-11')
    await click(cell(stretch, '2026-11-10')!)
    await waitFor(() => cell(stretch, '2026-11-10')!.dataset.state === 'missed', 'cleared')
    // Today's mark checks in and takes back.
    await click(cell(stretch, '2026-11-11')!)
    await waitFor(() => cell(stretch, '2026-11-11')!.getAttribute('aria-pressed') === 'true', 'checked in')
    await waitFor(() => document.querySelector('[data-tile="today"] [data-tile-value]')!.textContent === '1 of 2', 'counted')
    await click(cell(stretch, '2026-11-11')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-11')))?.deleted_at, 'taken back')
    await r.unmount()
  })

  it('an amount habit\'s earlier day opens Set amount; below 640 px the rows stay', async () => {
    const water = await habit('Water', 'every day', '2026-11-09', { habit_amount: 8, habit_unit: 'glasses' })
    await completeTask(water, { today: '2026-11-09' })
    await updateTask(water, { due: { date: '2026-11-11' } })
    let r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(water, '2026-11-10'), 'the board')
    await click(cell(water, '2026-11-10')!)
    await waitFor(() => !!document.querySelector('[data-amount-dialog], [role="dialog"]'), 'Set amount')
    await r.unmount()
    width = 600
    r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${water}"]`), 'the rows')
    expect(document.querySelector('[data-habit-board]')).toBeNull()
    await r.unmount()
  })

  it('an overdue habit: its own day and yesterday are set from the board, and today checks in', async () => {
    // Kept on Sunday, then not since Monday: a habit with no record yet has no missed days (fork: habit-overdue-today).
    const stretch = await habit('Stretch', 'every day', '2026-11-08')
    await completeTask(stretch, { today: '2026-11-08' })
    const read = await habit('Read', 'every day', '2026-11-08')
    await completeTask(read, { today: '2026-11-08' }) // kept on Sunday, then not since Monday
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-11'), 'the board')
    for (const date of ['2026-11-09', '2026-11-10', '2026-11-11']) expect(cell(stretch, date)!.tagName).toBe('BUTTON')
    expect(cell(stretch, '2026-11-11')!.dataset.checkIn).toBe(stretch)
    // Monday and yesterday are over: they read as missed until set; today reads as due, the check-in.
    expect(cell(stretch, '2026-11-10')!.getAttribute('aria-label')).toBe('Tuesday 10 November, missed')
    expect(cell(stretch, '2026-11-09')!.dataset.state).toBe('missed')
    expect(cell(stretch, '2026-11-11')!.dataset.state).toBe('pending')
    expect(document.querySelector('[data-tile="today"] [data-tile-value]')!.textContent).toBe('0 of 2')
    // Yesterday first: recorded, the habit stays on Monday.
    await click(cell(stretch, '2026-11-10')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-10')))?.completed_at, 'yesterday done')
    expect((await db.tasks.get(stretch))!.due?.date).toBe('2026-11-09')
    // Then Monday: done, and the habit moves on to today, the next day without a record.
    await click(cell(stretch, '2026-11-09')!)
    await waitFor(async () => (await db.tasks.get(stretch))!.due?.date === '2026-11-11', 'due today')
    await waitFor(() => cell(stretch, '2026-11-09')!.dataset.state === 'done' && cell(stretch, '2026-11-11')!.dataset.state === 'pending', 'drawn')
    // Today's mark of an overdue habit checks in today and leaves Monday and Tuesday to be filled in.
    await click(cell(read, '2026-11-11')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.completed_at, 'today checked in')
    await waitFor(() => cell(read, '2026-11-10')!.dataset.state === 'missed', 'yesterday missed')
    expect((await db.tasks.get(read))!.due?.date).toBe('2026-11-12')
    expect(cell(read, '2026-11-10')!.tagName).toBe('BUTTON')
    await r.unmount()
  })
})

describe('the month grid of an overdue habit', () => {
  it('offers Done, Tiny and Skipped on its own day and yesterday, without Clear, and not today', async () => {
    // Kept on Sunday, then not since Monday: a habit with no record yet has no missed days (fork: habit-overdue-today).
    const stretch = await habit('Stretch', 'every day', '2026-11-08')
    await completeTask(stretch, { today: '2026-11-08' })
    const r = await render(<HabitPage id={stretch} />)
    await waitFor(() => !!document.querySelector('[data-habit-history] [data-day="2026-11-10"]'), 'the grid')
    expect(document.querySelector('[data-habit-history] [data-day="2026-11-09"]')).not.toBeNull()
    expect(document.querySelector('[data-habit-history] [data-day="2026-11-11"]')).toBeNull()
    expect(document.querySelector('[data-habit-history] [data-date="2026-11-10"]')!.getAttribute('aria-label')).toContain('missed')
    await click(document.querySelector<HTMLElement>('[data-habit-history] [data-day="2026-11-10"]')!)
    await waitFor(() => !!document.querySelector('[role="menu"]'), 'the day menu')
    const items = [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].map((x) => x.textContent?.trim())
    expect(items).toEqual(['Done', 'Tiny version', 'Skipped', 'Failed', 'Note…'])
    await r.unmount()
  })
})

describe('the habit\'s dashboard', () => {
  it('shows the streak, best, strength, last 30 days and total kept days tiles and the weekday chart as a list', async () => {
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-02')
    for (const d of ['2026-11-02', '2026-11-04', '2026-11-06', '2026-11-09']) await completeTask(run, { today: d })
    const r = await render(<HabitPage id={run} />)
    await waitFor(() => !!document.querySelector('[data-weekday-chart]'), 'the page')
    const tile = (id: string) => document.querySelector(`[data-tile="${id}"] dd`)!.textContent
    expect(tile('streak')).toBe('4 days')
    expect(tile('best')).toBe('4 days')
    expect(tile('recent')).toBe('4 of 4')
    expect(document.querySelector('[data-tile="total"] dt')!.textContent).toBe('Total')
    expect(tile('total')).toBe('4 days')
    const days = [...document.querySelectorAll('[data-weekday-chart] li .sr-only')].map((x) => x.textContent)
    expect(days[0]).toBe('Monday, 2 of 2')
    expect(days[1]).toBe('Tuesday, 0 of 0')
    await r.unmount()
  })

  it('counts done and tiny days in Total, not skipped or open ones (#3441)', async () => {
    const run = await habit('Run', 'every day', '2026-11-11')
    await setPastDay(run, '2026-11-08', 'done', Date.now(), '2026-11-11')
    await setPastDay(run, '2026-11-09', 'tiny', Date.now(), '2026-11-11')
    await setPastDay(run, '2026-11-10', 'skipped', Date.now(), '2026-11-11')
    const r = await render(<HabitPage id={run} />)
    await waitFor(() => !!document.querySelector('[data-tile="total"]'), 'the total tile')
    expect(document.querySelector('[data-tile="total"] dd')!.textContent).toBe('2 days')
    await r.unmount()
  })
})

// Right-click a day's mark on the board (fork: habit-board-menu): today's check-in menu, an earlier day's menu.
describe('the board\'s right-click menu', () => {
  const rightClick = (el: Element): MouseEvent => {
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    act(() => { el.dispatchEvent(e) })
    return e
  }
  const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]')]
  const item = (label: string) => items().find((m) => m.textContent?.includes(label)) ?? null

  it('today\'s mark offers the check-in menu; the tiny version logs it', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-11'), 'the board')
    expect(rightClick(cell(stretch, '2026-11-11')!).defaultPrevented).toBe(true)
    await waitFor(() => !!item('Log the tiny version'), 'the menu')
    expect(item('Check in')).not.toBeNull()
    expect(item('Skip this day')).not.toBeNull()
    await click(item('Log the tiny version')!)
    await waitFor(() => cell(stretch, '2026-11-11')!.dataset.state === 'tiny', 'tiny logged')
    await r.unmount()
  })

  it('a times-per-week habit\'s today offers Skip this day and Note…; skipping leaves the series alone', async () => {
    const lift = await habit('Lift', 'every day', '2026-11-11', { habit_target: 3, habit_period: 'week' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(lift, '2026-11-11'), 'the board')
    rightClick(cell(lift, '2026-11-11')!)
    await waitFor(() => !!item('Skip this day'), 'the menu')
    expect(item('Check in')).not.toBeNull()
    expect(item('Note…')).not.toBeNull()
    await click(item('Skip this day')!)
    await waitFor(() => cell(lift, '2026-11-11')!.dataset.state === 'skipped', 'skipped')
    expect((await db.tasks.get(lift))!.due?.date).toBe('2026-11-11')
    await r.unmount()
  })

  it('a kept day\'s right-click offers Note…, which opens the day\'s note', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    await completeTask(stretch, { today: '2026-11-11' })
    const r = await render(<HabitsScreen />)
    // Kept before the screen opened, it waits in the folded Done today group (fork: habits-done-today).
    const done = () => document.querySelector<HTMLElement>('[data-habit-group="done"]')
    await waitFor(() => !!done(), 'Done today')
    expect(cell(stretch, '2026-11-11')).toBeNull()
    await click(done()!.querySelector<HTMLElement>('button')!)
    await waitFor(() => cell(stretch, '2026-11-11')?.dataset.state === 'done', 'kept')
    expect(rightClick(cell(stretch, '2026-11-11')!).defaultPrevented).toBe(true)
    await waitFor(() => !!item('Note…'), 'the menu')
    expect(item('Skip this day')).toBeNull()
    await click(item('Note…')!)
    await waitFor(() => !!document.querySelector('[data-testid="day-note"]'), 'the note')
    await r.unmount()
  })

  it('an unchecked plain habit\'s today offers Skip this day but not Note…', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-11'), 'the board')
    rightClick(cell(stretch, '2026-11-11')!)
    await waitFor(() => !!item('Skip this day'), 'the menu')
    expect(item('Note…')).toBeNull()
    await r.unmount()
  })

  it('an earlier day\'s mark offers Done, Tiny version, Skipped and Clear; a dot has no menu', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-09')
    await completeTask(stretch, { today: '2026-11-09' })
    await updateTask(stretch, { due: { date: '2026-11-11' } }) // the 10th missed
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-09')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-10'), 'the board')
    expect(rightClick(cell(run, '2026-11-10')!).defaultPrevented).toBe(false)
    rightClick(cell(stretch, '2026-11-10')!)
    await waitFor(() => !!item('Skipped'), 'the menu')
    expect(item('Done')).not.toBeNull()
    expect(item('Tiny version')).not.toBeNull()
    await click(item('Skipped')!)
    await waitFor(() => cell(stretch, '2026-11-10')!.dataset.state === 'skipped', 'skipped')
    await r.unmount()
  })

  it('replacing yesterday’s skip with Failed ends the streak while today is pending', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-08')
    await completeTask(stretch, { today: '2026-11-08' })
    await completeTask(stretch, { today: '2026-11-09' })
    const { setPastDay } = await import('../../lib/habitActions')
    await setPastDay(stretch, '2026-11-10', 'skipped')
    const r = await render(<HabitsScreen />)
    const streak = () => document.querySelector('[data-tile="streak"] [data-tile-value]')?.textContent
    await waitFor(() => cell(stretch, '2026-11-10')?.dataset.state === 'skipped', 'skipped')
    expect(streak()).toBe('2 days')
    rightClick(cell(stretch, '2026-11-10')!)
    await waitFor(() => !!item('Failed'), 'the menu')
    await click(item('Failed')!)
    await waitFor(() => cell(stretch, '2026-11-10')!.dataset.state === 'failed', 'failed')
    expect(document.querySelector('[data-board-streak]')?.textContent).toBe('0')
    expect(streak()).toBe('–')
    await r.unmount()
  })

  it('Failed marks an earlier day with a cross, and it breaks the streak where Skipped did not (habit-failed)', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-09')
    await completeTask(stretch, { today: '2026-11-09' })
    await updateTask(stretch, { due: { date: '2026-11-11' } }) // the 10th missed
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-10'), 'the board')
    rightClick(cell(stretch, '2026-11-10')!)
    await waitFor(() => !!item('Failed'), 'the menu')
    await click(item('Failed')!)
    await waitFor(() => cell(stretch, '2026-11-10')!.dataset.state === 'failed', 'failed')
    const { db } = await import('../../lib/db')
    const { occurrenceId } = await import('../../lib/ids')
    const rec = await db.tasks.get(occurrenceId(stretch, '2026-11-10'))
    expect(rec).toMatchObject({ skipped: true, failed: true })
    expect(cell(stretch, '2026-11-10')!.querySelector('[data-ring="failed"]')).not.toBeNull()
    await r.unmount()
  })
})

describe('a habit with times on the board (habit-times D6)', () => {
  it('a partly done earlier day is a share-filled mark, missed; today\'s mark checks in the next instance', async () => {
    const h = await habit('Stretch', 'every day', '2026-11-09', { habit_times: ['09:00', '13:00', '18:00'] })
    const { checkInInstance } = await import('../../lib/habitInstanceActions')
    await checkInInstance(h, '09:00', false, { today: '2026-11-10' })
    await checkInInstance(h, '13:00', false, { today: '2026-11-10' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(h, '2026-11-10'), 'the board')
    expect(cell(h, '2026-11-10')!.dataset.state).toBe('missed')
    expect(cell(h, '2026-11-10')!.getAttribute('aria-label')).toContain('2 of 3')
    await click(cell(h, '2026-11-11')!)
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '09:00')))?.outcome === 'done', 'next instance')
    await r.unmount()
  })

  it('the partly done day draws its share; today\'s right-click menu and the row menu act on the next instance', async () => {
    const h = await habit('Stretch', 'every day', '2026-11-11', { habit_times: ['09:00', '13:00', '18:00'] })
    const { checkInInstance } = await import('../../lib/habitInstanceActions')
    await checkInInstance(h, '09:00', false, { today: '2026-11-11' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => cell(h, '2026-11-11')?.getAttribute('aria-label')?.includes('1 of 3') ?? false, 'today 1 of 3')
    expect(cell(h, '2026-11-11')!.querySelector('[data-ring="partial"]')).not.toBeNull()
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    act(() => { cell(h, '2026-11-11')!.dispatchEvent(e) })
    const item = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes(label)) ?? null
    await waitFor(() => !!item('Check in next'), 'the instance menu')
    await click(item('Check in next')!)
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '13:00')))?.outcome === 'done', '13:00 checked in')
    await waitFor(() => cell(h, '2026-11-11')?.getAttribute('aria-label')?.includes('2 of 3') ?? false, 'today 2 of 3')
    await r.unmount()
  })

  it('below 640 px the row\'s thread reads the partly done day', async () => {
    width = 600
    const h = await habit('Stretch', 'every day', '2026-11-09', { habit_times: ['09:00', '13:00', '18:00'] })
    const { checkInInstance } = await import('../../lib/habitInstanceActions')
    await checkInInstance(h, '09:00', false, { today: '2026-11-10' })
    const r = await render(<HabitsScreen />)
    const day = () => document.querySelector<HTMLElement>(`[data-habit-row="${h}"] [data-thread] [aria-label*="10 November"]`)
    await waitFor(() => day()?.getAttribute('aria-label')?.includes('1 of 3') ?? false, 'the row thread')
    expect(document.querySelector(`[data-habit-row="${h}"] [data-thread] [data-mark="partial"]`)).not.toBeNull()
    await r.unmount()
  })

  it('below 640 px the row\'s check button and Space check in the next instance', async () => {
    width = 600
    const h = await habit('Stretch', 'every day', '2026-11-11', { habit_times: ['09:00', '13:00', '18:00'] })
    const r = await render(<HabitsScreen />)
    const button = () => document.querySelector<HTMLElement>(`[data-habit-row="${h}"] [data-check-in]`)
    await waitFor(() => !!button(), 'the row')
    await click(button()!)
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '09:00')))?.outcome === 'done', '09:00')
    const row = document.querySelector<HTMLElement>(`[data-habit-row="${h}"]`)!
    act(() => { row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })) })
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '13:00')))?.outcome === 'done', '13:00')
    expect((await db.tasks.get(occurrenceId(h, '2026-11-11')))?.completed_at ?? null).toBeNull()
    await r.unmount()
  })

  it('a habit with times not due today checks in early from the board and the row, writing no instance for today', async () => {
    const h = await habit('Stretch', 'every mon', '2026-11-16', { habit_times: ['09:00', '13:00', '18:00'] })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(h, '2026-11-11'), 'the board')
    await click(cell(h, '2026-11-11')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(h, '2026-11-11')))?.completed_at, 'recorded today')
    expect((await db.tasks.get(h))!.due?.date).toBe('2026-11-16')
    expect(await db.tasks.get(occurrenceId(h, '2026-11-16'))).toBeUndefined()
    expect(await db.habitInstances.count()).toBe(0)
    await r.unmount()
  })

  it('below 640 px a habit with times not due today checks in early from the button and Space', async () => {
    width = 600
    const h = await habit('Stretch', 'every mon', '2026-11-16', { habit_times: ['09:00', '13:00', '18:00'] })
    const other = await habit('Read', 'every mon', '2026-11-16', { habit_times: ['09:00', '18:00'] })
    const r = await render(<HabitsScreen />)
    const button = () => document.querySelector<HTMLElement>(`[data-habit-row="${h}"] [data-check-in]`)
    await waitFor(() => !!button(), 'the row')
    await click(button()!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(h, '2026-11-11')))?.completed_at, 'button recorded today')
    const row = document.querySelector<HTMLElement>(`[data-habit-row="${other}"]`)!
    act(() => { row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })) })
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(other, '2026-11-11')))?.completed_at, 'Space recorded today')
    for (const id of [h, other]) {
      expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-16')
      expect(await db.tasks.get(occurrenceId(id, '2026-11-16'))).toBeUndefined()
    }
    expect(await db.habitInstances.count()).toBe(0)
    await r.unmount()
  })
})

// Done today is scoped to a visit of the list (review of #68).
describe('Done today across the habit page', () => {
  it('a habit checked in on its page is under Done today back on the list', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(stretch, '2026-11-11'), 'the board')
    await r.rerender(<HabitsScreen id={stretch} />)
    await completeTask(stretch, { today: '2026-11-11' })
    // The page shows the check-in before the person goes back.
    await waitFor(() => document.querySelector('[data-habit-numbers] [data-tile="streak"] dd')?.textContent === '1 day', 'kept on the page')
    await r.rerender(<HabitsScreen />)
    await waitFor(() => !!document.querySelector('[data-habit-group="done"]'), 'Done today')
    expect(cell(stretch, '2026-11-11')).toBeNull()
    await r.unmount()
  })
})

// The week's change shows on the board's row (review of #68).
describe('the week\'s change on the board', () => {
  it('a habit due since last week shows its change under its title', async () => {
    const read = await habit('Read', 'every day', '2026-11-02')
    for (const d of ['02', '03', '04', '09', '10']) await completeTask(read, { today: `2026-11-${d}` })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-board-row="${read}"] [data-trend]`), 'the change')
    await r.unmount()
  })
})

// Skipped or failed today get their own folded group after Done today (today-habit-deck D7).
describe('Skipped / Failed', () => {
  async function settledScreen(w: number) {
    width = w
    const { skipToday } = await import('../../lib/habitActions')
    const read = await habit('Read', 'every day', '2026-11-11')
    await completeTask(read, { today: '2026-11-11' })
    const run = await habit('Run', 'every day', '2026-11-11')
    await skipToday(run, { today: '2026-11-11' })
    const journal = await habit('Journal', 'every day', '2026-11-11')
    await skipToday(journal, { today: '2026-11-11', failed: true })
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    const r = await render(<HabitsScreen />)
    const group = (k: string) => document.querySelector<HTMLElement>(`[data-habit-group="${k}"]`)
    await waitFor(() => !!group('settled') && !!group('done'), 'the groups')
    return { r, group, read, run, journal, stretch }
  }

  it('on the board, a kept habit is under Done today and skipped or failed ones under Skipped / Failed, its own fold', async () => {
    const { r, group, read, run, journal } = await settledScreen(1280)
    expect(group('settled')!.textContent).toContain('Skipped / Failed')
    expect(group('settled')!.textContent).toContain('2')
    expect(group('done')!.textContent).toContain('1')
    await click(group('settled')!.querySelector<HTMLElement>('button')!)
    await waitFor(() => !!group('settled')!.querySelector(`[data-board-row="${journal}"]`), 'unfolded')
    expect(group('settled')!.querySelector(`[data-board-row="${run}"]`)).not.toBeNull()
    expect(group('settled')!.querySelector(`[data-board-row="${read}"]`)).toBeNull()
    expect(cell(journal, '2026-11-11')!.querySelector('[data-ring="failed"]')).not.toBeNull()
    // Done today keeps its own fold.
    expect(group('done')!.querySelector(`[data-board-row="${read}"]`)).toBeNull()
    await r.unmount()
  })

  it('on a narrow screen too; one skipped while looking stays until the screen opens again; none, no group', async () => {
    const { r, group, stretch } = await settledScreen(390)
    expect(group('settled')).not.toBeNull()
    const { skipToday } = await import('../../lib/habitActions')
    const inPart = () => [...document.querySelectorAll<HTMLElement>('[data-habit-group]')].filter((g) => g.dataset.habitGroup !== 'settled' && g.dataset.habitGroup !== 'done').some((g) => g.textContent?.includes('Stretch'))
    expect(inPart()).toBe(true)
    touchHabit(stretch)
    await act(async () => { await skipToday(stretch, { today: '2026-11-11' }) })
    await waitFor(() => group('settled')!.textContent!.includes('2'), 'still two')
    expect(inPart()).toBe(true)
    await r.unmount()
    await db.tasks.clear()
    await habit('Walk', 'every day', '2026-11-11')
    const again = await render(<HabitsScreen />)
    await waitFor(() => document.body.textContent!.includes('Walk'), 'the list')
    expect(group('settled')).toBeNull()
    await again.unmount()
  })
})
