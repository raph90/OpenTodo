// @vitest-environment happy-dom
// A habit's entry scheduled as a task (fork: habit-scheduled-entry): an open occurrence record
// moved to today (the habit "scheduled as a task") is not listed as a task of its own while
// Habits is on, since the habit's card or row stands for it; checking the habit in clears it.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { refreshViewerZone, setDateTime } from '../../lib/dates'
import { platform } from '../../lib/platform'
import { checkIn, setPastDay } from '../../lib/habitActions'
import { belongsToOpenHabit } from '../../lib/habits'
import { taskIndexOf } from '../../lib/liveTasks'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { resetPanel } from '../panel'

const TODAY = '2026-12-09'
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
  vi.restoreAllMocks()
  refreshViewerZone()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** A habit and yesterday's entry, still open, moved to today at 08:00. */
async function habitWithMovedEntry(extra: Record<string, unknown>, due: string): Promise<{ id: string; entry: string }> {
  const id = await createTask({ title: 'Lift at the gym', due: { date: due, time: '08:00' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  const entry = occurrenceId(id, '2026-12-08')
  await db.tasks.put({ ...(await db.tasks.get(id))!, id: entry, habit: false, recurrence: null, series_id: id, occurrence_date: '2026-12-08', due: { date: TODAY, time: '08:00' } } as never)
  return { id, entry }
}

describe('a habit scheduled as a task', () => {
  it.each([
    { date: TODAY, localDay: 'tomorrow', cleared: false },
    { date: '2026-12-08', localDay: 'today', cleared: true },
  ])('a check-in clears only entries due today: 23:00 UTC on $date is $localDay in Tokyo', async ({ date, cleared }) => {
    vi.spyOn(platform.timeZone, 'current').mockReturnValue('Asia/Tokyo')
    refreshViewerZone()
    const { id, entry } = await habitWithMovedEntry({}, TODAY)
    await updateTask(entry, { due: { date, time: '23:00', tz: 'UTC' } })
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect(!!(await db.tasks.get(entry))!.deleted_at).toBe(cleared)
  })

  it('its open entry belongs to the habit, so Today does not list it as a task', async () => {
    const { id, entry } = await habitWithMovedEntry({}, TODAY)
    const plain = await createTask({ title: 'Pick up the tree', due: { date: TODAY } })
    const all = await db.tasks.toArray()
    const map = taskIndexOf(all)
    expect(belongsToOpenHabit(map.get(id)!, map)).toBe(true)
    expect(belongsToOpenHabit(map.get(entry)!, map)).toBe(true)
    expect(belongsToOpenHabit(map.get(plain)!, map)).toBe(false)
  })

  it('checking in a daily habit clears its entry scheduled for today', async () => {
    const { id, entry } = await habitWithMovedEntry({}, TODAY)
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(entry))?.deleted_at).toBeTruthy()
  })

  it('checking in a times-per-week habit whose series stands later clears it too', async () => {
    const { id, entry } = await habitWithMovedEntry({ habit_target: 4, habit_period: 'week' }, '2026-12-14')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(entry))?.deleted_at).toBeTruthy()
  })

  it('setting today to Done in the month grid clears it too; an earlier day does not', async () => {
    const { id, entry } = await habitWithMovedEntry({ habit_target: 4, habit_period: 'week' }, '2026-12-14')
    await setPastDay(id, '2026-12-07', 'done', Date.now(), TODAY)
    expect((await db.tasks.get(entry))?.deleted_at).toBeFalsy()
    await setPastDay(id, TODAY, 'done', Date.now(), TODAY)
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).toBeTruthy()
    expect((await db.tasks.get(entry))?.deleted_at).toBeTruthy()
  })
})
