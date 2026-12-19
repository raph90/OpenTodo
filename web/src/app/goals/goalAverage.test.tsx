// @vitest-environment happy-dom
// The Average goal's form and page (OpenSpec change goal-average-metric, 4.1-4.2):
// the settings save as Average fields, an older Running average opens as Average,
// Below needs a start above the target, and a habit-sourced goal lists the habit's days.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { occurrenceId } from '../../lib/ids'
import { createMeasure } from '../../lib/measureActions'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { createStat } from '../../lib/statActions'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 2, 4, 12, 0)) // Wednesday 4 March 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const radio = (group: string, label: string) =>
  [...document.querySelectorAll<HTMLElement>(`[aria-label="${group}"] [role="radio"], [aria-label="${group}"] button`)].find((b) => b.textContent === label)!

describe('the Average form', () => {
  it.each([
    ['Activities', 'pages'], ['Habit', 'pages'],
    ['Activities', 'books'], ['Habit', 'books'],
    ['Rename', 'chapters'],
  ])('preserves the right unit after a measure changes units: %s → %s', async (action, unit) => {
    const measure = await createMeasure({ title: 'Reading', unit: 'pages', kind: 'read', format: 'number', places: 0, direction: 'up' })
    const id = await createGoal({ title: 'Read', start_date: null, target_date: null, metric_kind: 'average', metric_target: 20,
      metric_measure_id: measure, metric_unit: 'books', metric_group: 'day' })
    const habit = await createTask({ title: 'Read', recurrence: 'every day', due: { date: '2026-03-02' } })
    await updateTask(habit, { habit: true, habit_measure: true, habit_unit: unit })
    const close = vi.fn()
    const open = async () => render(<GoalForm goal={await db.goals.get(id)} goals={[]} habits={await db.tasks.toArray()} measures={await db.measures.toArray()} today="2026-03-04" onClose={close} />)
    const form = await open()
    if (unit !== 'pages') await updateGoal(id, { metric_unit: 'chapters' })
    if (action === 'Rename') {
      await type(q<HTMLInputElement>('[data-goal-title]')!, 'Read more')
    } else {
      await click(radio('Values', action))
      if (action === 'Activities') await type(q<HTMLInputElement>('input[placeholder="kg"]')!, unit)
      else await act(() => {
        const select = q<HTMLSelectElement>('[data-goal-habit]')!
        select.value = habit
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await click(q('[data-goal-save]')!)
    await waitFor(() => close.mock.calls.length > 0, 'save goal')
    await form.unmount()
    expect((await db.goals.get(id))?.metric_unit).toBe(unit)
    const reopened = await open()
    if (action === 'Activities') expect(q<HTMLInputElement>('input[placeholder="kg"]')?.value).toBe(unit)
    if (action === 'Habit') expect(q<HTMLSelectElement>('[data-goal-habit]')?.value).toBe(habit)
    await reopened.unmount()
  })

  it('explains each grouping choice only when the goal offers it', async () => {
    const stat = await createStat({ title: 'Focus', baseline: 70 })
    const r = await render(<GoalForm goals={[]} stats={await db.stats.toArray()} today="2026-03-04" onClose={() => {}} />)
    try {
      const choose = (selector: string, value: string) => act(() => {
        const el = q<HTMLSelectElement>(selector)!
        el.value = value
        el.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await choose('[data-goal-metric-kind]', 'average')
      const hint = (field: string) => q(`[aria-label="${field}"]`)?.parentElement?.querySelector('[data-field-hint]')?.getAttribute('aria-label')
      expect(hint('Per')).toBe('Group values by day or week, then average the results.')
      expect(hint('Within each')).toBe('Total adds the values in each day or week. Average divides that total by the number of values.')

      await choose('[data-goal-measure]', `stat:${stat}`)
      expect(q('[aria-label="Per"]')).toBeNull()
      expect(q('[aria-label="Within each"]')).toBeNull()
      expect(q('[aria-label^="Group values by day or week"]')).toBeNull()
      expect(q('[aria-label^="Total adds the values"]')).toBeNull()
    } finally {
      await r.unmount()
    }
  })

  it('saves the settings as Average fields; Below needs a start above the target', async () => {
    const onClose = vi.fn()
    const r = await render(<GoalForm goals={[]} today="2026-03-04" onClose={onClose} />)
    await type(q<HTMLInputElement>('[data-goal-title]')!, 'Sleep')
    const kind = q<HTMLSelectElement>('[data-goal-metric-kind]')!
    kind.value = 'average'
    kind.dispatchEvent(new Event('change', { bubbles: true }))
    await waitFor(() => !!q('[data-goal-average]'), 'the settings')
    await type(q<HTMLInputElement>('[data-goal-fill]')!, '6.5')
    await type(q<HTMLInputElement>('[data-goal-window]')!, '4')
    await type(q<HTMLInputElement>('[data-goal-metric-target]')!, '7.5')
    await click(radio('Success when the average is', 'At or below'))
    await click(q('[data-goal-save]')!)
    await waitFor(() => document.body.textContent!.includes('For Below, set a start above the target.'), 'the start error')
    expect(await db.goals.count()).toBe(0)
    await click(radio('Success when the average is', 'At or above'))
    await type(q<HTMLInputElement>('[data-goal-metric-start]')!, '6.5')
    await click(q('[data-goal-save]')!)
    await waitFor(async () => (await db.goals.count()) === 1, 'saved')
    const g = (await db.goals.toArray())[0]
    expect(g).toMatchObject({ metric_kind: 'average', metric_group: 'day', metric_combine: 'mean', metric_fill: 6.5, metric_window_weeks: 4, metric_target: 7.5, metric_start: 6.5, metric_direction: 'above' })
    await r.unmount()
  })

  it.each(['Habit', 'Measure or stat'])('keeps the displayed zero when switching from Activities to %s', async (source) => {
    const id = await createGoal({ title: 'Pages', start_date: '2026-03-02', target_date: null, metric_kind: 'average', metric_target: 20, metric_source: 'activities', metric_group: 'day', metric_fill: null })
    const habit = await createTask({ title: 'Read', recurrence: 'every day', due: { date: '2026-03-02' } })
    await updateTask(habit, { habit: true, habit_measure: true, habit_unit: 'pages' })
    const measure = await createMeasure({ title: 'Pages', unit: 'pages', kind: 'read', format: 'number', places: 0, direction: 'up' })
    const close = vi.fn()
    const open = async () => render(<GoalForm goal={await db.goals.get(id)} goals={[]} habits={await db.tasks.toArray()} measures={await db.measures.toArray()} today="2026-03-04" onClose={close} />)
    const r = await open()
    await click(radio('Values', source))
    const isHabit = source === 'Habit'
    await act(() => {
      const select = q<HTMLSelectElement>(isHabit ? '[data-goal-habit]' : '[data-goal-measure]')!
      select.value = isHabit ? habit : measure
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(q<HTMLInputElement>('[data-goal-fill]')!.value).toBe('0')
    await click(q('[data-goal-save]')!)
    await waitFor(() => close.mock.calls.length > 0, 'save new source')
    await r.unmount()
    expect(await db.goals.get(id)).toMatchObject(isHabit ? { metric_source: 'habit', metric_habit_id: habit } : { metric_source: '', metric_measure_id: measure })
    const reopened = await open()
    expect(q<HTMLInputElement>('[data-goal-fill]')!.value).toBe('0')
    await reopened.unmount()
  })

  it('opens a Running average as Average and saves it as one', async () => {
    const id = await createGoal({ title: 'Sleep', start_date: '2026-01-01', target_date: null, metric_kind: 'running_average', metric_target: 7, metric_window_weeks: 4 })
    const goal = (await db.goals.get(id))!
    const r = await render(<GoalForm goal={goal} goals={[goal]} today="2026-03-04" onClose={() => {}} />)
    expect(q<HTMLSelectElement>('[data-goal-metric-kind]')!.value).toBe('average')
    expect(q<HTMLInputElement>('[data-goal-window]')!.value).toBe('4')
    await click(q('[data-goal-save]')!)
    await waitFor(async () => (await db.goals.get(id))?.metric_kind === 'average', 'converted')
    expect(await db.goals.get(id)).toMatchObject({ metric_group: 'week', metric_combine: 'mean', metric_fill: null, metric_window_weeks: 4, metric_target: 7 })
    await r.unmount()
  })
})

describe('a goal that reads a habit', () => {
  it('lists the habit days with their numbers, and says so when the habit is deleted', async () => {
    const read = await createTask({ title: 'Read in bed', due: { date: '2026-03-02' }, recurrence: 'every day' })
    await updateTask(read, { habit: true, habit_measure: true, habit_unit: 'pages' })
    await completeTask(read, { today: '2026-03-02' })
    await updateTask(occurrenceId(read, '2026-03-02'), { habit_value: 32 })
    const id = await createGoal({ title: 'Pages', start_date: '2026-03-02', target_date: null, metric_kind: 'average', metric_unit: 'pages', metric_target: 20, metric_source: 'habit', metric_habit_id: read, metric_group: 'day', metric_combine: 'sum', metric_fill: 0 })
    const r = await render(<GoalPage id={id} />)
    await waitFor(() => !!q('[data-habit-value="2026-03-02"]'), 'the values')
    expect(q('[data-habit-value="2026-03-02"]')!.textContent).toContain('32 pages')
    expect(q('[data-habit-value="2026-03-03"]')!.textContent).toContain('0 pages')
    expect(q('[data-goal-progress]')!.textContent).toBe('16 / 20 pages')
    await updateTask(read, { deleted_at: Date.now() })
    await waitFor(() => !!q('[data-testid="habit-values-missing"]'), 'the deleted habit')
    await r.unmount()
  })
})
