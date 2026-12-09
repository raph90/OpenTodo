// @vitest-environment happy-dom
// "Times per week" habits log today and any earlier day (fork: target-habit-log, upstream
// #2648). Their series can stand on a later date (a day with any record is skipped when the
// series moves), so checking in recorded that later day ("Check in early"): it records today
// now, the series stays, and the month grid edits today and every earlier day.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { checkIn } from '../../lib/habitActions'
import { editableDay } from '../../lib/habits'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { resetPanel } from '../panel'
import { checkStateOf } from './HabitRow'
import { stripHabits } from './TodayStrip'
import { HabitHistory } from '../HabitHistory'
import { render, waitFor } from '../../ui/test-utils'

const TODAY = '2026-12-09' // Wednesday
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 9, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** A 4-a-week habit whose series already stands on next Monday, as the user's did. */
async function lift(): Promise<string> {
  const id = await createTask({ title: 'Lift at the gym', due: { date: '2026-12-14' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_target: 4, habit_period: 'week' })
  return id
}
const rows = async (id: string) => db.tasks.filter((x) => x.id === id || x.series_id === id).toArray()

describe('a times-per-week habit whose series stands later than today', () => {
  it('offers a plain check-in for today, never "Check in early"', async () => {
    const id = await lift()
    const series = (await db.tasks.get(id))!
    expect(checkStateOf(series, await rows(id), TODAY)).toBe('due')
  })

  it('is in Today\'s strip, though its series stands later', async () => {
    const id = await lift()
    expect(stripHabits(await db.tasks.toArray(), TODAY).map((h) => h.task.id)).toEqual([id])
  })

  it('checking in records today and leaves the series where it was', async () => {
    const id = await lift()
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-14'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-14')
    expect(checkStateOf((await db.tasks.get(id))!, await rows(id), TODAY)).toBe('kept')
  })
})

describe('editableDay', () => {
  it('a times-per-week habit edits today and any earlier day, whatever it shows; never a later one', () => {
    for (const state of ['pending', 'blank', 'upcoming', 'rest', 'done', 'skipped'] as const) {
      expect(editableDay({ date: TODAY, state }, TODAY, true)).toBe(true)
      expect(editableDay({ date: '2026-12-02', state }, TODAY, true)).toBe(true)
      expect(editableDay({ date: '2026-12-14', state }, TODAY, true)).toBe(false)
    }
  })

  it('other habits keep their rules: a pending or blank day is not editable', () => {
    expect(editableDay({ date: TODAY, state: 'pending' }, TODAY)).toBe(false)
    expect(editableDay({ date: '2026-12-02', state: 'blank' }, TODAY)).toBe(false)
    expect(editableDay({ date: '2026-12-02', state: 'missed' }, TODAY)).toBe(true)
  })
})

describe('the month grid of a times-per-week habit', () => {
  it('offers the day menu on today and an earlier day, and not on a later one', async () => {
    const id = await lift()
    const series = (await db.tasks.get(id))!
    const r = await render(<HabitHistory series={series} records={await rows(id)} today={TODAY} onPick={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-date="2026-12-09"]'), 'the month')
    const menu = (date: string) => document.querySelector(`[data-date="${date}"] [data-day="${date}"]`)
    expect(menu('2026-12-09')).not.toBeNull()
    expect(menu('2026-12-02')).not.toBeNull()
    expect(menu('2026-12-14')).toBeNull()
    await r.unmount()
  })
})
