// @vitest-environment happy-dom
// A planned item names its goals under it on Today (fork change goal-plan-goals).
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { logicalToday } from '../../lib/dates'
import { createGoal } from '../../lib/goalActions'
import { setGoalsOn } from '../../lib/goalPrefs'
import { planOnDays } from '../../lib/goalPlanActions'
import { createTask, resetDeviceId } from '../../lib/ops'
import { setAccountRowLayout } from '../../lib/rowLayout'
import { render, waitFor } from '../../ui/test-utils'
import { TaskListView } from '../TaskListView'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setGoalsOn(true)
})

it('a task planned for two goals shows a flag and both names, comma separated; an unplanned one shows none', async () => {
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: null, target_date: null }, 1)
  const calm = await createGoal({ title: 'Sleep well', start_date: null, target_date: null }, 2)
  const run = await createTask({ title: 'Long run', due: { date: today } })
  await createTask({ title: 'Call the bank', due: { date: today } })
  await planOnDays(fit, { kind: 'task', id: run }, [today], { today })
  await planOnDays(calm, { kind: 'task', id: run }, [today], { today })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const mark = () => r.container.querySelector<HTMLElement>(`[data-task-id="${run}"] [data-plan-goals]`)
  await waitFor(() => !!r.container.querySelector(`[data-task-id="${run}"]`), 'the row')
  // Read aloud as "For Get fit, Sleep well".
  await waitFor(() => !!mark()?.textContent?.includes('For Get fit, Sleep well'), 'both goals')
  expect(mark()!.querySelector('[data-icon="flag"], svg')).not.toBeNull()
  expect(r.container.querySelectorAll('[data-plan-goals]')).toHaveLength(1)
  await r.unmount()
})

it('the Detailed row layout names the goals too', async () => {
  await setAccountRowLayout('detailed')
  const today = logicalToday()
  const fit = await createGoal({ title: 'Get fit', start_date: null, target_date: null }, 1)
  const run = await createTask({ title: 'Long run', due: { date: today } })
  await planOnDays(fit, { kind: 'task', id: run }, [today], { today })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => r.container.querySelector(`[data-task-id="${run}"]`)?.getAttribute('data-row-layout') === 'detailed', 'a Detailed row')
  await waitFor(() => !!r.container.querySelector(`[data-task-id="${run}"] [data-plan-goals]`)?.textContent?.includes('Get fit'), 'the goal')
  await r.unmount()
})
