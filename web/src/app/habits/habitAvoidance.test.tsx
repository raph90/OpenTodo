import { describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createHabit, checkIn, setPastDay } from '../../lib/habitActions'
import { habitStats, isAvoidHabit, keptDays, threadDays } from '../../lib/habits'
import { planLog } from '../../lib/habitLog'
import { scoreHabitForGoal } from '../../lib/goals'
import { keptRate } from '../../lib/trends'
import { checkInsOf, spanMeasure } from '../../lib/habitNotes'
import { resetDeviceId } from '../../lib/ops'

describe('avoidance habits', () => {
  it('counts a conflicting legacy mark once across history, goals, trends and a mode switch', async () => {
    useDatabase('avoid-outcomes-' + Math.random())
    resetDeviceId()
    const { id } = (await createHabit({ title: 'No soda', rule: 'every day', mode: 'avoid', tiny: '', anchor: '', part: null }))!
    const today = '2026-11-14'
    const start = '2026-11-12'
    const series = { ...(await db.tasks.get(id))!, due: { date: start } }
    const changes = planLog(series, [], today, 'failed', 'party', 100, today)
    expect(changes).toMatchObject([{ patch: { slipped: true, skipped: false, failed: false, tiny: false } }])
    if (!Array.isArray(changes)) throw Error(changes)
    const record = { ...series, ...changes[0].patch, id: changes[0].entityId, skipped: true, slipped: true, failed: true }
    const rows = [series, record]
    const days = threadDays(series, rows, today)
    expect(days.at(-1)?.state).toBe('slipped')
    expect(checkInsOf(series, rows)[0].state).toBe('slipped')
    expect(spanMeasure(days)).toEqual({ kept: 2, of: 3 })
    expect(keptRate(series, rows, start, today, today)).toBe(2 / 3)
    expect(scoreHabitForGoal(series, rows, start, today, today)).toMatchObject({ kept: 2, total: 3 })
    expect(threadDays({ ...series, habit_mode: '' }, rows, today).at(-1)?.state).toBe('failed')
  })

  it('creates an avoidance habit, counts unlogged days, resets on slip, and restores on clear', async () => {
    useDatabase('avoid-habits-' + Math.random())
    resetDeviceId()
    const created = await createHabit({
      title: 'No soda', rule: 'every day', mode: 'avoid', tiny: 'ignored', anchor: 'At lunch', part: null,
    })
    expect(created).not.toBeNull()
    const id = created!.id
    await db.tasks.update(id, { due: { date: '2026-11-10' } })
    const series = (await db.tasks.get(id))!
    expect(isAvoidHabit(series)).toBe(true)
    expect(series.habit_tiny).toBe('')

    // 4 completed clean days before 2026-11-14
    let all = await db.tasks.toArray()
    expect(habitStats(series, all, '2026-11-14')).toMatchObject({ current: 4, best: 4, pending: false, overdue: false, kept: 4, keptOf: 4 })
    expect(keptDays(series, all, undefined, '2026-11-14')).toBe(4)

    // Log a slip today -> streak resets to 0, series.due stays at 2026-11-10
    await setPastDay(id, '2026-11-14', 'slipped', 200, '2026-11-14')
    all = await db.tasks.toArray()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-10')
    expect(habitStats(series, all, '2026-11-14')).toMatchObject({ current: 0, best: 4, pending: false, overdue: false })
    expect(threadDays(series, all, '2026-11-14').at(-1)?.state).toBe('slipped')
    // checkIn() on an avoidance habit is a no-op and never moves the anchor date
    expect(await checkIn(id, false, { today: '2026-11-14', now: 250 })).toBeNull()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-10')

    // Clear the slip -> streak returns to 4
    await setPastDay(id, '2026-11-14', 'clear', 300, '2026-11-14')
    all = await db.tasks.toArray()
    expect(habitStats(series, all, '2026-11-14')).toMatchObject({ current: 4, best: 4 })
    expect(threadDays(series, all, '2026-11-14').at(-1)?.state).toBe('done')

    // planLog rejects done/tiny on avoid habit
    expect(planLog(series, all, '2026-11-14', 'done', '', 400, '2026-11-14')).toBe('invalid_input')
    expect(planLog(series, all, '2026-11-14', 'tiny', '', 400, '2026-11-14')).toBe('invalid_input')
  })
})
