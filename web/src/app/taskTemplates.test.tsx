// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createActivity } from '../lib/activityActions'
import { db } from '../lib/db'
import * as dates from '../lib/dates'
import tree from '../../../internal/agenttools/testdata/task_template.json'
import { applyOps, mutateMany, createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { addReminder } from '../lib/reminders'
import { addStatEffect, createStat } from '../lib/statActions'
import { setCurrentUserId } from '../lib/sharing'
import { saveTaskTemplate, deleteTaskTemplate, createFromTemplate, readTree, updateTaskTemplate } from '../lib/taskTemplates'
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
  expect(await db.effects.toArray()).toEqual(expect.arrayContaining([
    expect.objectContaining({ source_id: step.id, target_id: 'monitor' }),
    expect.objectContaining({ source_id: step.id, target_kind: 'stat', target_id: 'skill', amount: -3, cap: 8 }),
  ]))
  await expect(createFromTemplate('snapshot')).rejects.toThrow()
})

it('edits a nested draft offline without changing the saved date anchor or existing tasks', async () => {
  const root = await createTask({ title: 'Release', estimate_minutes: 20, due: { date: '2026-12-16' } })
  const child = await createTask({ title: 'Build', parent_id: root })
  const grandchild = await createTask({ title: 'Check output', parent_id: child, estimate_minutes: 60 })
  const stat = await createStat({ title: 'Craft' })
  await addStatEffect(stat, { kind: 'task', id: grandchild }, { trigger: '', amount: 7, cap: 9 })
  const id = await saveTaskTemplate(root)
  const first = await createFromTemplate(id)
  const original = (await db.taskTemplates.get(id))!
  const screen = await render(<TaskTemplates onClose={() => {}} />)
  const edit = () => document.querySelector<HTMLElement>('[aria-label="Edit Release"]')
  const title = () => document.querySelector<HTMLTextAreaElement>('#edit-task-template [data-task-title]')!
  const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent === text)!
  await waitFor(() => !!edit(), 'edit template')
  await click(edit()!)
  await type(title(), 'Discard')
  await click(button('Cancel'))
  expect((await db.taskTemplates.get(id))!.tree).toBe(original.tree)
  vi.setSystemTime(new Date(2026, 11, 18, 12))
  await click(edit()!)
  await type(title(), 'Weekly release')
  await click(button('Add a subtask'))
  await type(title(), 'Discard this step')
  await click(button('Cancel'))
  expect(title().value).toBe('Weekly release')
  expect(button('Discard this step')).toBeUndefined()
  await click(document.querySelector<HTMLElement>('[data-part="estimate"]')!)
  const duration = document.querySelector<HTMLInputElement>('input[aria-label="Estimate"]')!
  await type(duration, '45m')
  await key(duration, 'Enter')
  await key(duration, 'Escape')
  await click(button('Build'))
  await type(title(), 'Build app')
  await click(button('Done'))
  await click(button('Add a subtask'))
  await type(title(), 'Publish')
  await click(button('Done'))
  await click(button('Save'))
  await waitFor(() => !!document.querySelector('[aria-label="Edit Weekly release"]'), 'saved')
  const copy = await createFromTemplate(id)
  expect(await db.tasks.get(copy)).toMatchObject({ title: 'Weekly release', estimate_minutes: 45, due: { date: '2026-12-20' } })
  const tasks = await db.tasks.toArray()
  const children = tasks.filter(task => task.parent_id === copy).sort((a, b) => a.position - b.position)
  expect(children.map(c => c.title)).toEqual(['Build app', 'Publish'])
  const nested = tasks.find(c => c.parent_id === children[0].id)!
  expect(nested).toMatchObject({ title: 'Check output', estimate_minutes: 60 })
  const effects = await db.effects.toArray()
  expect(effects).toHaveLength(3)
  expect(new Set(effects.map(e => e.source_id)).size).toBe(3)
  expect(effects.find(e => e.source_id === nested.id)).toMatchObject({ target_id: stat, amount: 7, cap: 9 })
  expect(readTree((await db.taskTemplates.get(id))!.tree).day).toBe(readTree(original.tree).day)
  for (const old of [first, root]) expect(await db.tasks.get(old)).toMatchObject({ title: 'Release', estimate_minutes: 20 })
  await expect(updateTaskTemplate(original, readTree(original.tree).steps)).rejects.toThrow()
  await screen.unmount()
})
