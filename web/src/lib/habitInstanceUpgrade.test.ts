import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { useDatabase } from './db'

it.each([38, 41, 44])('preserves upstream people and fork records when upgrading v%i', async (version) => {
  const name = `fork-upgrade-${version}`
  const old = new Dexie(name)
  const fork = version === 44
  old.version(version).stores({
    goalMetricEntries: fork ? 'id, goal_id, date, measure_id' : 'id, goal_id, date',
    ...(fork ? { taskTemplates: 'id' } : { people: 'id', personLinks: 'id, person_id, task_id' }),
    ...(version === 41 ? { circles: 'id', personTies: 'id', personTouches: 'id, person_id' } : {}),
  })
  const table = fork ? 'taskTemplates' : 'people'
  const record = { id: 'existing', name: 'Ada' }
  await old.table(table).put(record)
  await old.table('goalMetricEntries').put({ id: 'reading', measure_id: 'm' })
  old.close()
  const db = useDatabase(name)
  try {
    await db.open()
    expect(await db.table(table).get(record.id)).toEqual(record)
    expect(await db.goalMetricEntries.where('measure_id').equals('m').count()).toBe(1)
    expect(await db.personLinks.where('task_id').equals('t').count()).toBe(0)
    expect(await db.personTouches.where('person_id').equals('existing').count()).toBe(0)
    expect(await db.taskTemplates.count()).toBe(fork ? 1 : 0)
    expect(await db.habitInstances.count()).toBe(0)
  } finally {
    await db.delete()
  }
})

it.each([36, 37])('upgrades v%i without losing habit instances or resurfacing notes', async (version) => {
  const name = `fork-upgrade-${version}`
  const old = new Dexie(name)
  const fork = version === 36
  const table = fork ? 'habitInstances' : 'resurface'
  old.version(version).stores({
    [table]: fork ? 'id, series_id, date' : 'id',
    comments: fork ? 'id, task_id' : 'id, task_id, note_id',
  })
  const record = fork ? { id: 'moved', series_id: 'habit', date: '2026-12-13', time: '13:00' } : { id: 'note', next_date: '2026-12-15' }
  await old.table(table).put(record)
  old.close()
  const db = useDatabase(name)
  try {
    await db.open()
    expect(await db.table(table).get(record.id)).toEqual(record)
    expect(await db.habitInstances.where('series_id').equals('habit').count()).toBe(fork ? 1 : 0)
    expect(await db.resurface.count()).toBe(fork ? 0 : 1)
    expect(await db.comments.where('note_id').equals('note').count()).toBe(0)
  } finally {
    await db.delete()
  }
})
