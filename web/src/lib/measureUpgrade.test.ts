import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createGoal, logGoalMetric } from './goalActions'
import { evaluateGoal, type GoalEvalContext } from './goals'
import { goalEntries } from './measures'
import { measureIdOfGoal, planMeasureUpgrade, upgradeGoalMeasures, upgradeStamp } from './measureUpgrade'
import { mutateMany } from './ops'

const TODAY = '2026-06-30'

async function context(): Promise<GoalEvalContext> {
  const [goals, links, raw, measures] = await Promise.all([db.goals.toArray(), db.goalLinks.toArray(), db.goalMetricEntries.toArray(), db.measures.toArray()])
  return { goals, links, entries: goalEntries(goals, raw, measures), tasks: [], projects: [], labels: [] }
}

async function scores(): Promise<Record<string, { progress: number }>> {
  const ctx = await context()
  return Object.fromEntries(ctx.goals.map((g) => [g.title, { progress: Math.round(evaluateGoal(g, ctx, 'whole', TODAY).progress * 1000) / 1000 }]))
}

beforeEach(async () => {
  useDatabase(`measure-upgrade-${Math.random()}`)
  await db.open()
})

const base = { start_date: '2026-01-01', target_date: '2026-12-31' }

describe('the upgrade of goals with their own entries (measures D3)', () => {
  it('keeps every result for total, latest, milestone and average goals', async () => {
    const save = await createGoal({ ...base, title: 'Save £5k', metric_kind: 'total', metric_start: 0, metric_target: 5000, metric_unit: '£' })
    const weight = await createGoal({ ...base, title: 'Weight', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const pages = await createGoal({ ...base, title: 'Pages', metric_kind: 'milestone', metric_start: 0, metric_target: 300 })
    const sleep = await createGoal({ ...base, title: 'Sleep', metric_kind: 'average', metric_start: 0, metric_target: 480, metric_unit: 'h:mm', metric_group: 'day', metric_combine: 'mean' })
    for (const [d, v] of [['2026-02-01', 2000], ['2026-03-01', 1200]] as const) await logGoalMetric(save, d, v)
    for (const [d, v] of [['2026-02-01', 86.5], ['2026-04-01', 84.25]] as const) await logGoalMetric(weight, d, v)
    await logGoalMetric(pages, '2026-03-01', 120)
    for (const [d, v] of [['2026-06-01', 420], ['2026-06-02', 480]] as const) await logGoalMetric(sleep, d, v)

    const before = await scores()
    expect(before['Save £5k'].progress).toBeCloseTo(0.64)
    await upgradeGoalMeasures()
    expect(await scores()).toEqual(before)

    const m = await db.measures.get(measureIdOfGoal(save))
    expect(m).toMatchObject({ title: 'Save £5k', unit: '£', kind: 'counted', format: 'number', places: 0 })
    expect(await db.measures.get(measureIdOfGoal(weight))).toMatchObject({ kind: 'read', direction: 'down', places: 2 })
    expect(await db.measures.get(measureIdOfGoal(sleep))).toMatchObject({ unit: '', format: 'duration' })
    expect((await db.goals.get(save))?.metric_measure_id).toBe(measureIdOfGoal(save))
    expect((await db.goalMetricEntries.toArray()).every((e) => e.measure_id)).toBe(true)

    // Idempotent: nothing left to do.
    expect(planMeasureUpgrade(await db.goals.toArray(), await db.goalMetricEntries.toArray())).toEqual([])
  })

  it('records a value from the goal\'s page on its measure, keeping goal_id', async () => {
    const save = await createGoal({ ...base, title: 'Save', metric_kind: 'total', metric_start: 0, metric_target: 100 })
    await upgradeGoalMeasures()
    const goal = (await db.goals.get(save))!
    const id = await logGoalMetric(goal, '2026-05-01', 10)
    expect(await db.goalMetricEntries.get(id)).toMatchObject({ goal_id: save, measure_id: measureIdOfGoal(save) })
  })

  it('tags an entry an older client logged after the upgrade', async () => {
    const save = await createGoal({ ...base, title: 'Save', metric_kind: 'total', metric_start: 0, metric_target: 100 })
    await upgradeGoalMeasures()
    await mutateMany([{ entity: 'goal_metric_entry', entityId: 'old-client', patch: { goal_id: save, date: '2026-05-01', value: 25 } }])
    expect((await scores()).Save.progress).toBeCloseTo(0.25)
    await upgradeGoalMeasures()
    expect((await db.goalMetricEntries.get('old-client'))?.measure_id).toBe(measureIdOfGoal(save))
    expect((await scores()).Save.progress).toBeCloseTo(0.25)
  })

  it('an offline device upgrading later never brings back a deleted or renamed measure (PR #78 review)', async () => {
    const save = await createGoal({ ...base, title: 'Save', metric_kind: 'total', metric_start: 0, metric_target: 100 })
    const before = (await db.goals.get(save))!
    const entries = await db.goalMetricEntries.toArray()
    await upgradeGoalMeasures()
    const id = measureIdOfGoal(save)
    await mutateMany([{ entity: 'measure', entityId: id, patch: { title: 'Savings pot', deleted_at: 1 } }])
    // Device B still has the goal without a measure and upgrades it now.
    await mutateMany(planMeasureUpgrade([before], entries).filter((c) => c.entity !== 'goal_metric_entry'), { stampAt: upgradeStamp(before) })
    expect(await db.measures.get(id)).toMatchObject({ title: 'Savings pot', deleted_at: 1 })
  })

  it('leaves an Average goal on activities without a measure (PR #78 review)', async () => {
    const id = await createGoal({ ...base, title: 'Calories', metric_kind: 'average', metric_start: 0, metric_target: 2000, metric_group: 'day', metric_combine: 'sum', metric_source: 'activities' })
    expect(planMeasureUpgrade(await db.goals.toArray(), await db.goalMetricEntries.toArray())).toEqual([])
    await upgradeGoalMeasures()
    expect((await db.goals.get(id))?.metric_measure_id).toBeFalsy()
    expect(await db.measures.count()).toBe(0)
  })

  it('converges when two devices upgrade the same goal offline', async () => {
    const save = await createGoal({ ...base, title: 'Save', metric_kind: 'total', metric_start: 0, metric_target: 5000 })
    await logGoalMetric(save, '2026-02-01', 3200)
    const goals = await db.goals.toArray()
    const entries = await db.goalMetricEntries.toArray()
    // Both devices plan the same ops; applying both leaves one measure and each entry once.
    await mutateMany(planMeasureUpgrade(goals, entries))
    await mutateMany(planMeasureUpgrade(goals, entries))
    expect(await db.measures.count()).toBe(1)
    expect(await db.goalMetricEntries.count()).toBe(1)
    const s = await scores()
    expect(s.Save.progress).toBeCloseTo(0.64)
  })

  it('lets two goals read one measure', async () => {
    const june = await createGoal({ ...base, title: 'Squat 90', metric_kind: 'latest', metric_start: 0, metric_target: 90, metric_unit: 'kg' })
    await upgradeGoalMeasures()
    const measureId = measureIdOfGoal(june)
    await createGoal({ ...base, title: 'Squat 100', metric_kind: 'latest', metric_start: 0, metric_target: 100, metric_unit: 'kg' })
    const dec = (await db.goals.toArray()).find((g) => g.title === 'Squat 100')!
    await mutateMany([{ entity: 'goal', entityId: dec.id, patch: { metric_measure_id: measureId } }])
    await logGoalMetric((await db.goals.get(june))!, '2026-06-01', 85)
    const ctx = await context()
    const detail = (title: string) => evaluateGoal(ctx.goals.find((g) => g.title === title)!, ctx, 'whole', TODAY).items.find((i) => i.kind === 'metric')?.detail
    expect(detail('Squat 90')).toBe('85 kg → 90 kg')
    expect(detail('Squat 100')).toBe('85 kg → 100 kg')
  })
})
