// @vitest-environment happy-dom
// Targets and amounts on screen (OpenSpec change habit-targets, tasks 3.1, 3.2, 3.3, 3.4).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { changeAmount, checkIn, setPastDay, skipToday } from '../../lib/habitActions'
import { habitStats, restingHabitIds, threadDays } from '../../lib/habits'
import { undoBatch } from '../../lib/undo'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { HabitFormDialog } from './HabitForm'
import HabitsScreen from './HabitsScreen'
import { stripHabits } from './TodayStrip'

const originalMedia = window.matchMedia
afterEach(() => { window.matchMedia = originalMedia })
beforeEach(async () => {
  // These tests read the habit rows, which the screen shows below 640 px (habits-board D1).
  window.matchMedia = ((media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 13, 12, 0)) // Friday 13 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

async function habit(title: string, extra: Record<string, unknown>): Promise<string> {
  const id = await createTask({ title, due: { date: '2026-11-13' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}

const TODAY = '2026-11-13'
const water = (id: string) => db.tasks.get(id).then((x) => x!)
const rows = async (id: string) => db.tasks.filter((x) => x.id === id || x.series_id === id).toArray()
const stats = async (id: string) => habitStats(await water(id), await rows(id), TODAY, { tallies: await db.habitTallies.toArray() })

describe('the New habit form (3.1)', () => {
  it('creates Gym three times a week and Water with 8 glasses', async () => {
    const r = await render(<HabitFormDialog req={{}} task={null} />)
    await type(document.querySelector<HTMLInputElement>('[data-habit-title]')!, 'Gym')
    await click([...document.querySelectorAll<HTMLElement>('[data-habit-often] button')].find((b) => b.textContent === 'Times per week')!)
    expect(document.querySelector('[data-habit-amount]')).toBeNull()
    await type(document.querySelector<HTMLInputElement>('[data-habit-times]')!, '3')
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.filter((x) => x.title === 'Gym').count()) === 1, 'Gym')
    expect(await db.tasks.filter((x) => x.title === 'Gym').first()).toMatchObject({ recurrence: 'every day', habit: true, habit_target: 3, habit_period: 'week', habit_amount: 0 })
    await r.unmount()
    const r2 = await render(<HabitFormDialog req={{}} task={null} />)
    await type(document.querySelector<HTMLInputElement>('[data-habit-title]')!, 'Water')
    await type(document.querySelector<HTMLInputElement>('[data-habit-goal]')!, '8')
    await type(document.querySelector<HTMLInputElement>('[data-habit-unit]')!, 'glasses')
    await click(document.querySelector<HTMLInputElement>('[data-habit-ask]')!)
    await click(document.querySelector('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.filter((x) => x.title === 'Water').count()) === 1, 'Water')
    expect(await db.tasks.filter((x) => x.title === 'Water').first()).toMatchObject({ recurrence: 'every day', habit_amount: 8, habit_unit: 'glasses', habit_step: 1, habit_ask: true, habit_target: 0 })
    await r2.unmount()
  })
})

describe('amounts (3.2)', () => {
  it('Eight glasses, Reaching the amount, Fixing a mistake', async () => {
    const id = await habit('Water', { habit_amount: 8, habit_unit: 'glasses' })
    for (let i = 0; i < 5; i++) await checkIn(id, false, { today: TODAY })
    // "5 of 8 glasses", partial and kept, not yet completed.
    expect(await stats(id)).toMatchObject({ amount: 5, goal: 8, pending: true })
    expect(await db.tasks.get(occurrenceId(id, TODAY))).toBeUndefined()
    expect(await db.habitTallies.count()).toBe(1)
    for (let i = 0; i < 3; i++) await checkIn(id, false, { today: TODAY })
    const record = await db.tasks.get(occurrenceId(id, TODAY))
    expect(record?.completed_at).not.toBeNull()
    expect((await water(id)).due?.date).toBe('2026-11-14')
    expect((await stats(id))!.amount).toBe(8)
    // Subtract: 7 of 8, partial again, the completion undone.
    await changeAmount(id, { add: -1 }, { today: TODAY })
    expect((await stats(id))!.amount).toBe(7)
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.deleted_at).not.toBeNull()
  })

  it('undoing the log that reached the goal, under a later log, keeps the check-in (PR #80 review)', async () => {
    const id = await habit('Water', { habit_amount: 8, habit_unit: 'glasses' })
    const first = await changeAmount(id, { add: 8 }, { today: TODAY })
    await changeAmount(id, { add: 1 }, { today: TODAY })
    const r = await undoBatch(first!.entry!.id)
    expect(r.skipped).toEqual(['Water'])
    expect((await stats(id))!.amount).toBe(9)
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.deleted_at ?? null).toBeNull()
    expect((await water(id)).due?.date).toBe('2026-11-14')
  })

  it('an exact amount sets the own tally to the rest', async () => {
    const id = await habit('Water', { habit_amount: 8, habit_unit: 'glasses' })
    await db.habitTallies.put({ id: 'other', series_id: id, date: TODAY, device: 'phone-b', count: 3, created_at: 1, deleted_at: null, _clock: {} })
    await changeAmount(id, { exact: 5 }, { today: TODAY })
    expect((await stats(id))!.amount).toBe(5)
    const own = (await db.habitTallies.toArray()).find((x) => x.id !== 'other')!
    expect(own.count).toBe(2)
  })

  it('a habit that asks how much: the check button opens the field with the step, and adds what is typed (habit-ask-amount)', async () => {
    const id = await habit('Meditate', { habit_amount: 5, habit_unit: 'minutes', habit_step: 5, habit_ask: true })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-check-in="${id}"]`), 'the row')
    expect(document.querySelector(`[data-check-in="${id}"]`)?.getAttribute('aria-label')).toBe('Add an amount to Meditate')
    await click(document.querySelector(`[data-check-in="${id}"]`)!)
    await waitFor(() => !!document.querySelector('[data-habit-set-amount]'), 'the amount field')
    const field = document.querySelector<HTMLInputElement>('[data-habit-set-amount]')!
    expect(field.value).toBe('5')
    expect(await db.habitTallies.count()).toBe(0)
    await type(field, '20')
    await click(document.querySelector('[data-habit-amount-save]')!)
    await waitFor(async () => (await stats(id))?.amount === 20, 'twenty minutes')
    await waitFor(() => !document.querySelector('[data-habit-set-amount]'), 'the field closed')
    await r.unmount()
  })
})

describe('combined amount and private readings', () => {
  it('cancels without writes, validates all fields, and undoes an addition below target with its reading', async () => {
    const { bulkToast } = await import('../bulk/toastStore')
    const { habitReadingRequest } = await import('../../lib/habitReadingStore')
    const { createMeasure } = await import('../../lib/measureActions')
    const { linkChanges } = await import('../../lib/habitMeasureLinks')
    const { mutateMany } = await import('../../lib/ops')
    const id = await habit('Water', { habit_amount: 8, habit_step: 2, habit_ask: true })
    const measure = (title: string) => createMeasure({ title, unit: '', kind: 'read', format: 'number', places: 1, direction: 'up' })
    const [energy, sleep] = await Promise.all([measure('Energy'), measure('Sleep')])
    const links = linkChanges(id, [{ id: energy, preset: null }, { id: sleep, preset: null }], 1)
    await mutateMany(links)
    const page = await render(<HabitsScreen />)
    const open = async () => {
      await waitFor(() => !!document.querySelector(`[data-check-in="${id}"]`), 'the check button')
      await click(document.querySelector(`[data-check-in="${id}"]`)!)
      await waitFor(() => !!document.querySelector('input[aria-label="Energy"]'), 'combined amount and reading form')
    }
    const input = () => document.querySelector<HTMLInputElement>('input[aria-label="Energy"]')!
    const save = () => click(document.querySelector('[data-habit-amount-save]')!)
    await open()
    await type(input(), '7')
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    expect(await db.habitTallies.count()).toBe(0)
    expect(await db.goalMetricEntries.count()).toBe(0)
    await open()
    await type(input(), 'not a number')
    await save()
    expect(await db.habitTallies.count()).toBe(0)
    expect(await db.goalMetricEntries.count()).toBe(0)
    await type(input(), '7')
    await save()
    await waitFor(async () => (await stats(id))?.amount === 2, 'below-target amount')
    expect(await db.goalMetricEntries.toArray()).toMatchObject([{ measure_id: energy, goal_id: '', value: 7 }])
    expect(habitReadingRequest.get()).toBeNull()
    await waitFor(() => !!bulkToast()?.undoId, 'the Undo toast')
    await undoBatch(bulkToast()!.undoId!)
    expect((await stats(id))?.amount ?? 0).toBe(0)
    expect((await db.goalMetricEntries.toArray()).filter((e) => !e.deleted_at)).toHaveLength(0)
    await open()
    await type(input(), '9')
    await mutateMany([{ entity: 'effect', entityId: links[0].entityId, patch: { deleted_at: Date.now() } }])
    await save()
    await waitFor(() => !!page.container.ownerDocument.body.textContent?.includes('This measure is no longer linked to the habit.'), 'stale reading rejected')
    expect((await stats(id))?.amount ?? 0).toBe(0)
    expect((await db.goalMetricEntries.toArray()).filter((e) => !e.deleted_at)).toHaveLength(0)
    expect(habitReadingRequest.get()).toBeNull()
    await page.unmount()
  })
})

describe('Clear on a past day of an amount habit', () => {
  const PAST = '2026-11-11'
  const tally = (id: string, date: string, count: number, device = 'phone-a') =>
    db.habitTallies.put({ id: `t-${device}-${date}`, series_id: id, date, device, count, created_at: 1, deleted_at: null, _clock: {} })
  // Due since the 1st with an earlier full day, so the habit has a history and a day without a record reads missed.
  const started = async () => {
    const id = await habit('Water', { habit_amount: 8, habit_unit: 'glasses' })
    await updateTask(id, { due: { date: '2026-11-01' } })
    await tally(id, '2026-11-08', 8, 'phone-z')
    return id
  }
  const dayAmount = async (id: string, date: string) => (await stats(id)) && threadDays(await water(id), await rows(id), TODAY, { tallies: await db.habitTallies.toArray() }).find((c) => c.date === date)

  it('a done day with a record and tallies reads missed after Clear, and one Undo brings both back', async () => {
    const id = await started()
    await tally(id, PAST, 5, 'phone-a')
    await tally(id, PAST, 4, 'phone-b')
    await setPastDay(id, PAST, 'done', 1, TODAY)
    expect((await dayAmount(id, PAST))?.state).toBe('done')
    const r = await setPastDay(id, PAST, 'clear', 2, TODAY)
    expect((await db.tasks.get(occurrenceId(id, PAST)))?.deleted_at).toBeTruthy()
    expect((await dayAmount(id, PAST))?.state).toBe('missed')
    await undoBatch(r!.entry!.id)
    expect((await dayAmount(id, PAST))?.state).toBe('done')
    expect((await db.habitTallies.toArray()).filter((x) => x.date === PAST).map((x) => x.count).sort()).toEqual([4, 5])
  })

  it('a day with tallies only (no record) can be cleared', async () => {
    const id = await started()
    await tally(id, PAST, 8)
    expect((await dayAmount(id, PAST))?.state).toBe('done')
    const r = await setPastDay(id, PAST, 'clear', 2, TODAY)
    expect(r).not.toBeNull()
    expect((await dayAmount(id, PAST))?.state).toBe('missed')
    await undoBatch(r!.entry!.id)
    expect((await dayAmount(id, PAST))?.state).toBe('done')
  })

  it('a Clear and a log at the same moment end as one after the other (PR #80 review)', async () => {
    const id = await started()
    await changeAmount(id, { add: 5 }, { today: TODAY, date: PAST })
    await Promise.all([changeAmount(id, { add: 1 }, { today: TODAY, date: PAST }), setPastDay(id, PAST, 'clear', 2, TODAY)])
    const sum = (await db.habitTallies.toArray()).filter((x) => x.date === PAST && !x.deleted_at).reduce((a, x) => a + x.count, 0)
    expect([0, 1]).toContain(sum)
  })

  it('leaves the other days tallies alone', async () => {
    const id = await started()
    await tally(id, PAST, 8)
    await tally(id, '2026-11-10', 8)
    await setPastDay(id, PAST, 'clear', 2, TODAY)
    expect((await dayAmount(id, '2026-11-10'))?.state).toBe('done')
    expect((await dayAmount(id, '2026-11-08'))?.state).toBe('done')
  })
})

describe('targets on screen (3.3, 3.4)', () => {
  it('Read a target bar: "This week, 2 of 3" and two of three parts filled; Target met leaves the strip', async () => {
    const gym = await habit('Gym', { habit_target: 3, habit_period: 'week' })
    await setPastDay(gym, '2026-11-09', 'done', Date.now(), TODAY)
    await setPastDay(gym, '2026-11-12', 'done', Date.now(), TODAY)
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!document.querySelector(`[data-habit-row="${gym}"] [data-target-bar]`), 'the bar')
    const bar = document.querySelector<HTMLElement>(`[data-habit-row="${gym}"] [data-target-bar]`)!
    expect(bar.getAttribute('aria-label')).toBe('This week, 2 of 3')
    expect(bar.querySelectorAll('[data-part="done"]')).toHaveLength(2)
    expect(document.querySelector(`[data-habit-row="${gym}"] [data-habit-measure]`)!.textContent).toBe('2 of 3 this week')
    await r.unmount()
    const all = await db.tasks.toArray()
    expect(stripHabits(all, TODAY).map((h) => h.task.id)).toContain(gym)
    await checkIn(gym, false, { today: TODAY })
    // Met on Friday: kept today, then gone from the strip on Saturday until Monday.
    expect(stripHabits(await db.tasks.toArray(), TODAY).find((h) => h.task.id === gym)?.kept).toBe(true)
    expect(stripHabits(await db.tasks.toArray(), '2026-11-14').map((h) => h.task.id)).not.toContain(gym)
    expect(stripHabits(await db.tasks.toArray(), '2026-11-16').map((h) => h.task.id)).toContain(gym)
  })

  it('A week that starts on Sunday: met on Wednesday, the habit rests on Saturday everywhere and is back on Sunday (habit-rest-everywhere)', async () => {
    const movie = await habit('Watch a movie', { habit_target: 1, habit_period: 'week' })
    await checkIn(movie, false, { today: '2026-11-11' })
    const all = await db.tasks.toArray()
    const sunday = { weekStart: 0 }
    // Saturday 14: the week of Sunday 8 holds its one check-in, so the strip and the widgets leave it out.
    expect(stripHabits(all, '2026-11-14', sunday).map((h) => h.task.id)).not.toContain(movie)
    expect(restingHabitIds(all, '2026-11-14', sunday).has(movie)).toBe(true)
    // Sunday 15 begins a new week for this person, not for a Monday one.
    expect(stripHabits(all, '2026-11-15', sunday).map((h) => h.task.id)).toContain(movie)
    expect(restingHabitIds(all, '2026-11-15', sunday).has(movie)).toBe(false)
    expect(stripHabits(all, '2026-11-15', { weekStart: 1 }).map((h) => h.task.id)).not.toContain(movie)
  })
})

describe('a habit skipped today (fork: habit-skip-card)', () => {
  it('stays in the strip as a skipped card for the day, and is offered again tomorrow', async () => {
    const salad = await habit('Salad', { habit_target: 2, habit_period: 'week' })
    const walk = await habit('Walk', {})
    await skipToday(salad, { today: TODAY })
    await skipToday(walk, { today: TODAY })
    const strip = stripHabits(await db.tasks.toArray(), TODAY)
    // A target habit (offered every day) and a plain one (whose skip moves it to tomorrow) alike.
    expect(strip.find((h) => h.task.id === salad)).toMatchObject({ kept: false, skipped: true })
    expect(strip.find((h) => h.task.id === walk)).toMatchObject({ kept: false, skipped: true })
    const tomorrow = stripHabits(await db.tasks.toArray(), '2026-11-14')
    expect(tomorrow.find((h) => h.task.id === salad)).toMatchObject({ kept: false, skipped: false })
  })
})

describe('a habit whose series stands on a missed day (fork: habit-overdue-today)', () => {
  // Kept Tuesday 10, so due Wednesday 11; not kept Wednesday or Thursday; today is Friday 13.
  const overdue = async (title: string, extra: Record<string, unknown> = {}) => {
    const id = await habit(title, extra)
    await updateTask(id, { due: { date: '2026-11-10' } })
    if (extra.habit_amount) await changeAmount(id, { add: Number(extra.habit_amount) }, { today: '2026-11-10' })
    else await checkIn(id, false, { today: '2026-11-10' })
    expect((await water(id)).due?.date).toBe('2026-11-11')
    return id
  }
  const states = async (id: string) => threadDays(await water(id), await rows(id), TODAY, { tallies: await db.habitTallies.toArray() }).slice(-3).map((c) => c.state)

  it('shows the days since as missed and today as due, not upcoming', async () => {
    const read = await overdue('Read')
    expect(await states(read)).toEqual(['missed', 'missed', 'pending'])
  })

  it('a check-in records today, not the missed day, and the series moves past today', async () => {
    const read = await overdue('Read')
    await checkIn(read, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(read, TODAY)))?.completed_at).toBeTruthy()
    expect(await db.tasks.get(occurrenceId(read, '2026-11-11'))).toBeUndefined()
    expect((await water(read)).due?.date).toBe('2026-11-14')
    expect(await states(read)).toEqual(['missed', 'missed', 'done'])
  })

  it('an amount habit reaching its goal today records today, not the missed day', async () => {
    const drink = await overdue('Drink', { habit_amount: 2 })
    await changeAmount(drink, { add: 2 }, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(drink, TODAY)))?.completed_at).toBeTruthy()
    expect(await db.tasks.get(occurrenceId(drink, '2026-11-11'))).toBeUndefined()
    expect((await water(drink)).due?.date).toBe('2026-11-14')
  })
})

