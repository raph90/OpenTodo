// @vitest-environment happy-dom
// Every item of a goal's Breakdown opens what it is (goal-breakdown-links).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal, setGoalLink } from '../../lib/goalActions'
import { setGoalsOn } from '../../lib/goalPrefs'
import { createLabel } from '../../lib/labels'
import { createMeasure } from '../../lib/measureActions'
import { createProject, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { GoalPage } from './GoalPage'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 1, 1, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  history.replaceState(null, '', '/')
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the Breakdown', () => {
  it('opens a sub-goal, habit, project, label and task from their names', async () => {
    await setGoalsOn(true)
    const dates = { start_date: '2026-01-01', target_date: '2026-06-30' }
    const goal = await createGoal({ ...dates, title: 'Fitness' }, 1)
    const run = await createGoal({ ...dates, title: 'Run' }, 2)
    const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: '2026-02-01' } })
    await updateTask(gym, { habit: true })
    const kit = await createProject({ name: 'Kit' })
    const outdoors = await createLabel({ name: 'outdoors' })
    const shoes = await createTask({ title: 'Buy shoes' })
    await setGoalLink(goal, 'goal', run, 1, 3)
    await setGoalLink(goal, 'habit', gym, 1, 3)
    await setGoalLink(goal, 'project', kit, 1, 4)
    await setGoalLink(goal, 'label', outdoors, 1, 5)
    await setGoalLink(goal, 'task', shoes, 1, 6)
    const r = await render(<GoalPage id={goal} />)
    const name = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-goal-breakdown-open]')].find((b) => b.textContent === text)
    await waitFor(() => ['Run', 'Gym', 'Kit', 'outdoors', 'Buy shoes'].every((n) => !!name(n)), 'every item named as a button')
    for (const [text, path] of [['Run', `/goals/${run}`], ['Gym', `/habits/${gym}`], ['Kit', `/project/${kit}`], ['outdoors', `/label/${outdoors}`]] as const) {
      await click(name(text)!)
      expect(location.pathname).toBe(path)
    }
    await click(name('Buy shoes')!)
    expect(location.pathname + location.search).toContain(shoes)
    await r.unmount()
  })

  it('opens the measure a goal\'s number reads', async () => {
    await setGoalsOn(true)
    const weight = await createMeasure({ title: 'Body weight', unit: 'kg', kind: 'read', format: 'number', places: 1, direction: 'down' })
    const goal = await createGoal({ start_date: '2026-01-01', target_date: '2026-06-30', title: 'Lighter', metric_kind: 'latest', metric_target: 80, metric_measure_id: weight })
    const r = await render(<GoalPage id={goal} />)
    const name = () => document.querySelector<HTMLButtonElement>('[data-goal-breakdown-open]')
    await waitFor(() => name()?.textContent === 'Body weight', 'the measure named')
    await click(name()!)
    expect(location.pathname).toBe(`/goals/measures/${weight}`)
    await r.unmount()
  })

  it('opens the habit a goal\'s number reads', async () => {
    await setGoalsOn(true)
    const gym = await createTask({ title: 'Gym', recurrence: 'every day', due: { date: '2026-02-01' } })
    await updateTask(gym, { habit: true })
    const goal = await createGoal({ start_date: '2026-01-01', target_date: '2026-06-30', title: 'Stronger', metric_kind: 'latest', metric_target: 80, metric_measure_id: `habit:${gym}:strength` })
    const r = await render(<GoalPage id={goal} />)
    const name = () => document.querySelector<HTMLButtonElement>('[data-goal-breakdown-open]')
    await waitFor(() => !!name(), 'the number named')
    await click(name()!)
    expect(location.pathname).toBe(`/habits/${gym}`)
    await r.unmount()
  })
})
