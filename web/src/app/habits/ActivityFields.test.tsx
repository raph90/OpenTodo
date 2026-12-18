// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { expect, it } from 'vitest'
import { createActivity } from '../../lib/activityActions'
import { db } from '../../lib/db'
import { createTask, updateTask } from '../../lib/ops'
import { click, key, render, waitFor } from '../../ui/test-utils'
import HabitFormHost from './HabitForm'
import { openHabitForm } from './habitFormStore'

it('saves a private activity with reverse check-in off by default, then removes it', async () => {
  const id = await createTask({ title: 'Walk', recurrence: 'every day', due: { date: '2026-10-12' } })
  await updateTask(id, { habit: true })
  const activity = await createActivity({ title: 'Exercise', serving: 1, unit: '' })
  const open = async () => {
    openHabitForm({ taskId: id })
    return render(<HabitFormHost />)
  }
  const find = (selector: string) => document.querySelector<HTMLElement>(selector)
  const toggle = () => find('[data-activity-links] [role="switch"]')
  const save = async () => {
    await click(find('[data-habit-save]')!)
    await waitFor(() => !find('[data-habit-save]'), 'closed')
  }
  const first = await open()
  await waitFor(() => !!find("[data-habit-save]"), "habit editor")
  await waitFor(() => !!find("[data-activity-links]"), "activity section")
  await click(find("[data-activity-links] summary")!)
  const picker = () => find('[data-activity-links] [role="combobox"]')
  await waitFor(() => !!picker(), 'activity picker')
  await act(async () => picker()!.focus())
  await key(find('[role="combobox"][aria-label="Add activity"]')!, 'Enter')
  expect(toggle()?.getAttribute('aria-checked')).toBe('false')
  await click(toggle()!)
  await save()
  await first.unmount()
  const second = await open()
  await waitFor(() => toggle()?.getAttribute('aria-checked') === 'true', 'saved opt-in')
  await click(find('[aria-label="Remove Exercise"]')!)
  await save()
  expect((await db.effects.where('target_id').equals(activity).first())?.deleted_at).toBeTruthy()
  await second.unmount()
})
