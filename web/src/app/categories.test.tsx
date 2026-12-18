// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createLabel } from '../lib/labels'
import { mutate, resetDeviceId } from '../lib/ops'
import { click, key, render, type, waitFor } from '../ui/test-utils'
import { MeasureForm } from './goals/MeasureForm'
import { ActivityForm } from './habits/activities/ActivityForm'

it.each(['activity', 'measure'])('saves several labels on a new %s, then removes one without losing unknown IDs', async (kind) => {
  useDatabase(`categories-${kind}`)
  resetDeviceId()
  await db.workspaces.bulkPut(['personal', 'other'].map((id) => ({
    id, name: id, icon: '', color: '', default: id === 'personal', role: 'owner' as const, ownerId: 'u1',
  })))
  await mutate('label', 'hidden', { name: 'Private', workspace_id: 'other' })
  const fitness = await createLabel({ name: 'Fitness' })
  const close = vi.fn()
  const read = async () => kind === 'activity' ? (await db.tasks.toArray())[0] : (await db.measures.toArray())[0]
  const form = async (edit = false) => render(kind === 'activity'
    ? <ActivityForm activity={edit ? (await db.tasks.toArray())[0] : null} onClose={close} opensPage={false} />
    : <MeasureForm measure={edit ? (await db.measures.toArray())[0] : null} habits={[]} onClose={close} onCreated={vi.fn()} />)
  const field = () => document.querySelector<HTMLInputElement>('input[role="combobox"]')!
  const save = () => click(document.querySelector(`[data-${kind}-save]`)!)
  const first = await form()
  await type(document.querySelector<HTMLInputElement>(`[data-${kind}-title]`)!, 'Distance')
  await act(async () => field().focus())
  await waitFor(() => document.querySelector('[role="option"]')?.textContent?.trim() === 'Fitness', 'existing label')
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(1)
  await key(field(), 'Enter')
  await waitFor(() => !!document.querySelector('[aria-label="Remove label Fitness"]'), 'picked label')
  await type(field(), 'Outdoors')
  await waitFor(() => !!document.querySelector('[role="option"]')?.textContent?.includes('Outdoors'), 'create option')
  await key(field(), 'Enter')
  await waitFor(() => !!document.querySelector('[aria-label="Remove label Outdoors"]'), 'new label')
  await save()
  await waitFor(() => close.mock.calls.length === 1, 'created')
  await first.unmount()
  const item = await read()
  const outdoors = (await db.labels.toArray()).find((l) => l.name === 'Outdoors')!.id
  expect(item.labels).toEqual([fitness, outdoors])
  await mutate(kind === 'activity' ? 'task' : 'measure', item.id, { labels: [fitness, outdoors, 'unknown', 'hidden'] })
  const edit = await form(true)
  await waitFor(() => !!document.querySelector('[aria-label="Remove label Fitness"]'), 'existing chip')
  expect(document.querySelector('[aria-label="Remove label Private"]')).toBeNull()
  await click(document.querySelector('[aria-label="Remove label Fitness"]')!)
  await save()
  await waitFor(() => close.mock.calls.length === 2, 'edited')
  expect((await read()).labels).toEqual([outdoors, 'unknown', 'hidden'])
  await edit.unmount()
})
