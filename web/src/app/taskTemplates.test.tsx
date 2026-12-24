// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createActivity } from '../lib/activityActions'
import { db } from '../lib/db'
import * as dates from '../lib/dates'
import tree from '../../../internal/agenttools/testdata/task_template.json'
import { applyOps, mutateMany, createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { addReminder } from '../lib/reminders'
import { setCurrentUserId } from '../lib/sharing'
import { saveTaskTemplate, deleteTaskTemplate, createFromTemplate } from '../lib/taskTemplates'
import { click, key, render, type, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'
import TaskTemplates from './TaskTemplates'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setCurrentUserId('ada')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 14, 12))
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

it('keeps a private offline snapshot and creates independent scheduled trees', async () => {
  const pid = await createProject({ name: 'Product' })
  const activity = await createActivity({ title: 'Ship', unit: '', serving: 1 })
  const root = await createTask({ title: 'Ship a PBI', project_id: pid, priority: 2, energy: 'deep', estimate_minutes: 45,
    activity_id: activity, due: { date: '2026-12-16' } })
  await createTask({ title: 'Deploy', project_id: pid, parent_id: root })
  await addReminder(root, { kind: 'absolute', fire_at: new Date(2026, 11, 15, 9).getTime() })
  const before = await db.tasks.count()
  const id = await saveTaskTemplate(root)
  expect(await db.tasks.count()).toBe(before)
  expect(await db.reminders.count()).toBe(1)
  await updateTask(root, { title: 'Changed' })
  vi.setSystemTime(new Date(2026, 11, 18, 12))
  const copy = await createFromTemplate(id)
  expect(await db.tasks.get(copy)).toMatchObject({ title: 'Ship a PBI', project_id: pid, priority: 2, energy: 'deep', estimate_minutes: 45, due: { date: '2026-12-20' } })
  expect((await db.tasks.toArray()).find(x => x.parent_id === copy)?.title).toBe('Deploy')
  expect((await db.effects.toArray()).find(x => x.source_id === copy)?.target_id).toBe(activity)
  expect((await db.reminders.toArray()).find(x => x.task_id === copy)?.fire_at).toBe(new Date(2026, 11, 19, 9).getTime())
  expect(await createFromTemplate(id)).not.toBe(copy)
  await deleteTaskTemplate(id)
  await expect(createFromTemplate(id)).rejects.toThrow()
  expect(await db.tasks.count()).toBe(before + 4)
})

it('reveals steps on demand and fuzzy-matches t: without creating a literal task', async () => {
  const root = await createTask({ title: 'Weekly review' })
  await createTask({ title: 'Plan next week', parent_id: root })
  await saveTaskTemplate(root)
  const screen = await render(<TaskTemplates onClose={() => {}} />)
  await waitFor(() => !!document.querySelector('[aria-expanded="false"]'), 'template')
  expect(document.body.textContent).not.toContain('Plan next week')
  await click(document.querySelector<HTMLElement>('[aria-expanded="false"]')!)
  expect(document.body.textContent).toContain('Plan next week')
  await screen.unmount()
  const onAdd = vi.fn()
  const line = await render(<QuickAdd placeholder="Add" onAdd={onAdd} />)
  await type(line.container.querySelector('textarea')!, 't: wkrv')
  const pick = () => line.container.querySelector<HTMLElement>('[aria-label="Task templates"] button')
  await waitFor(() => !!pick(), 'fuzzy match')
  expect(await db.tasks.count()).toBe(2)
  const input = line.container.querySelector('textarea')!
  await key(input, 'Escape')
  expect(pick()).toBeFalsy()
  expect(await db.tasks.count()).toBe(2)
  await type(input, 't: wkrv')
  await waitFor(() => !!pick(), 'match after cancellation')
  await key(input, 'Enter')
  await waitFor(async () => await db.tasks.count() === 4, 'tree created')
  expect(onAdd).not.toHaveBeenCalled()
  await line.unmount()
})

it('replays a shared tree once and keeps London wall time across the DST boundary', async () => {
  vi.spyOn(dates, 'viewerZone').mockReturnValue('Europe/London')
  vi.setSystemTime(new Date(2026, 2, 30, 12))
  await mutateMany([{ entity: 'task_template', entityId: 'snapshot', patch: { name: 'Release', tree: JSON.stringify(tree), created_at: 1 } }])
  await expect(createFromTemplate('snapshot')).rejects.toThrow()
  expect(await db.tasks.count()).toBe(0)
  await mutateMany([{ entity: 'task', entityId: 'monitor', patch: { title: 'Monitor', habit: true, habit_activity: true } }])
  const root = await createFromTemplate('snapshot')
  await deleteTaskTemplate('snapshot')
  const ops = await db.outbox.toArray()
  await db.delete()
  await db.open()
  await applyOps(ops)
  await applyOps(ops)
  expect(await db.tasks.count()).toBe(4)
  expect((await db.tasks.get(root))?.deadline).toBe('2026-03-31')
  expect((await db.reminders.toArray()).map(r => r.fire_at)).toEqual([1774857600000])
  const tasks = await db.tasks.toArray()
  const child = tasks.find(t => t.parent_id === root)!
  const step = tasks.find(t => t.parent_id === child.id)!
  expect(await db.effects.toArray()).toMatchObject([{ source_id: step.id, target_id: 'monitor' }])
  await expect(createFromTemplate('snapshot')).rejects.toThrow()
})
