import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createGoal, logGoalMetric, setGoalLink, updateGoal } from './goalActions'
import { goalRelationships } from './goalRelationships'
import { evaluateGoal } from './goals'
import { applyOps, getDeviceId, resetDeviceId } from './ops'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
})

const dates = { start_date: '2026-01-01', target_date: '2026-12-31' }
const goal = (title: string, parent_id?: string) => createGoal({ title, parent_id, counts_towards_parent: !!parent_id, ...dates })

it('edits the displayed legacy weight when duplicate rows exist', async () => {
  const parent = await goal('Fitness'), child = await goal('Run', parent)
  const id = await setGoalLink(parent, 'subgoal', child)
  const original = (await db.goalLinks.get(id))!
  await db.goalLinks.put({ ...original, id: 'z', weight: 3 })
  const weight = async () => goalRelationships(await db.goals.toArray(), await db.goalLinks.toArray()).edges[0].weight
  expect(await weight()).toBe(3)
  await updateGoal(child, { parentEdits: [{ action: 'edit', parentId: parent, legacy: true, weight: 5 }] })
  expect(await weight()).toBe(5)
})

it('edits only one weight and unlinks a single parent without touching readings', async () => {
  const a = await goal('Fitness'), b = await goal('Race')
  const child = await createGoal({ title: 'Run', ...dates, parentEdits: [
    { action: 'add', parentId: a, weight: 3, contributes: false },
    { action: 'add', parentId: b, weight: 1, contributes: true },
  ] })
  const reading = await logGoalMetric(child, dates.start_date, 5)
  const links = await db.goalLinks.toArray()
  const first = links.find((l) => l.goal_id === a)!
  const second = links.find((l) => l.goal_id === b)!
  expect(first).toMatchObject({ target_kind: 'goal', target_id: child, contributes: false })
  await db.outbox.clear()
  await updateGoal(child, { parentEdits: [{ action: 'edit', parentId: a, legacy: false, weight: 4 }] })
  expect(await db.outbox.toArray()).toMatchObject([{ entityId: first.id, field: 'weight' }])
  expect(await db.goalLinks.get(first.id)).toMatchObject({ weight: 4, created_at: first.created_at, contributes: false })
  await updateGoal(child, { parentEdits: [{ action: 'remove', parentId: a }] })
  expect((await db.goalLinks.get(first.id))?.deleted_at).toBeTruthy()
  expect(await db.goalLinks.get(second.id)).toEqual(second)
  expect(await db.goals.get(child)).toMatchObject({ ...dates, deleted_at: null })
  expect(await db.goalMetricEntries.get(reading)).toMatchObject({ value: 5, deleted_at: null })
})

it('clamps only an unshared legacy child and never clamps on link or unlink', async () => {
  const a = await goal('Fitness'), b = await goal('Race')
  const child = await goal('Run', a), solo = await goal('Swim', a)
  await setGoalLink(b, 'goal', child)
  await setGoalLink(b, 'subgoal', solo, 3)
  await updateGoal(a, { target_date: '2026-06-01' })
  await updateGoal(b, { start_date: '2026-02-01' })
  expect(await db.goals.get(solo)).toMatchObject({ target_date: '2026-06-01' })
  await updateGoal(child, { parentEdits: [{ action: 'remove', parentId: b }] })
  await updateGoal(a, { title: 'Training' })
  expect(await db.goals.get(child)).toMatchObject(dates)
})

it('refuses loops at save time and does not partly save a rejected batch', async () => {
  const a = await goal('Fitness'), b = await goal('Race'), child = await goal('Run', a)
  await setGoalLink(child, 'goal', b)
  await expect(setGoalLink(a, 'goal', a)).rejects.toThrow()
  await expect(updateGoal(a, { title: 'Changed', parentEdits: [{ action: 'add', parentId: b, weight: 1, contributes: true }] })).rejects.toThrow()
  expect((await db.goals.get(a))?.title).toBe('Fitness')
  expect(await db.goalLinks.count()).toBe(1)
})

it('enables a non-counting parent from Breakdown and removes both representations of a pair', async () => {
  const a = await goal('Fitness'), child = await goal('Run')
  const id = await setGoalLink(a, 'goal', child)
  await updateGoal(child, { parentEdits: [{ action: 'edit', parentId: a, legacy: false, contributes: false }] })
  expect((await db.goalLinks.get(id))?.contributes).toBe(false)
  expect(await setGoalLink(a, 'goal', child, 2)).toBe(id)
  expect(await db.goalLinks.get(id)).toMatchObject({ contributes: true, weight: 2 })
  await updateGoal(child, { parent_id: a, counts_towards_parent: true })
  await updateGoal(child, { parentEdits: [{ action: 'remove', parentId: a }] })
  expect((await db.goalLinks.get(id))?.deleted_at).toBeTruthy()
  expect((await db.goals.get(child))?.parent_id).toBeNull()
})

it('scopes a shared child to its original parent’s deadline without clamping its other parent', async () => {
  const race = await goal('Race'), fitness = await goal('Fitness')
  const run = await createGoal({ title: 'Run', ...dates, parent_id: race, counts_towards_parent: true, metric_kind: 'total', metric_target: 10 })
  await logGoalMetric(run, '2026-08-01', 8)
  await setGoalLink(fitness, 'goal', run)
  await updateGoal(race, { target_date: '2026-06-01' })
  const goals = await db.goals.toArray()
  const ctx = { goals, links: await db.goalLinks.toArray(), entries: await db.goalMetricEntries.toArray(), tasks: [], projects: [], labels: [] }
  const score = (id: string) => evaluateGoal(goals.find((g) => g.id === id)!, ctx, 'whole', '2026-09-01').progress
  expect(score(race)).toBe(0)
  expect(score(fitness)).toBeCloseTo(0.8)
  expect(await db.goals.get(run)).toMatchObject(dates)
})

it('converges after offline additions on two devices and keeps the other parent’s score when one deadline moves', async () => {
  const laptop = db.name
  const phone = `phone-${laptop}`
  async function on(name: string) {
    useDatabase(name)
    resetDeviceId()
    await db.meta.put({ key: 'userId', value: 'u1' })
    return getDeviceId()
  }
  async function send() {
    const ops = (await db.outbox.toArray()).map(({ local: _local, ...op }) => op)
    await db.outbox.clear()
    return ops
  }
  const fitness = await goal('Fitness'), race = await goal('Race')
  const run = await createGoal({ title: 'Run', ...dates, metric_kind: 'total', metric_target: 10 })
  await logGoalMetric(run, '2026-08-01', 8)
  const seed = await send()
  const laptopId = await getDeviceId()
  await setGoalLink(fitness, 'goal', run, 3)
  const fromLaptop = await send()
  expect(await on(phone)).not.toBe(laptopId)
  await applyOps(seed)
  await setGoalLink(race, 'goal', run, 1)
  const fromPhone = await send()
  await applyOps(fromLaptop)

  async function view() {
    const goals = await db.goals.toArray(), links = await db.goalLinks.toArray()
    const ctx = { goals, links, entries: await db.goalMetricEntries.toArray(), tasks: [], projects: [], labels: [] }
    const score = (id: string) => evaluateGoal(goals.find((g) => g.id === id)!, ctx, 'whole', '2026-09-01').progress
    return { edges: goalRelationships(goals, links).edges, run: await db.goals.get(run), fitness: score(fitness), race: score(race) }
  }
  const before = await view()
  expect(before).toMatchObject({ run: dates, fitness: expect.closeTo(0.8), race: 0.8 })
  expect(before.edges).toHaveLength(2)
  expect(before.edges).toEqual(expect.arrayContaining([
    expect.objectContaining({ parentId: fitness, childId: run, weight: 3 }),
    expect.objectContaining({ parentId: race, childId: run, weight: 1 }),
  ]))
  await on(laptop)
  await applyOps(fromPhone)
  expect(await view()).toEqual(before)
  await updateGoal(race, { target_date: '2026-06-01' })
  const after = await view()
  expect(after).toEqual({ ...before, race: 0 })
  const narrowed = await send()
  await on(phone)
  await applyOps(narrowed)
  expect(await view()).toEqual(after)
  await db.delete()
  await on(laptop)
})
