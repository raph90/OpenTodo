// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { expect, it } from 'vitest'
import { createActivity } from '../../lib/activityActions'
import { db } from '../../lib/db'
import { createTask } from '../../lib/ops'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { TaskTimeline } from './TaskTimeline'
import { showTaskDialog } from './taskDialogs'

it('picks a private activity by keyboard, shows the saved link and removes it', async () => {
  const id = await createTask({ title: 'Run' })
  const activity = await createActivity({ title: 'Exercise', serving: 1, unit: '' })
  const task = (await db.tasks.get(id))!
  const view = await render(<TaskTimeline task={task} userId="me" readOnly={false} />)
  const open = () => act(async () => { showTaskDialog(id, 'activity') })
  const link = () => db.effects.where('source_id').equals(id).first()
  await open()
  await waitFor(() => !!document.querySelector('[role="option"]'), 'activity')
  await key(document.querySelector<HTMLElement>('[role="combobox"]')!, 'Enter')
  await waitFor(async () => (await link())?.target_id === activity, 'task link')
  await open()
  const remove = () => document.querySelector<HTMLElement>('[aria-label="Remove Exercise"]')
  await waitFor(() => !!remove(), 'saved activity')
  await click(remove()!)
  await waitFor(async () => !!(await link())?.deleted_at, 'removed link')
  expect((await db.tasks.get(id))?.completed_at).toBeFalsy()
  await view.unmount()
})
