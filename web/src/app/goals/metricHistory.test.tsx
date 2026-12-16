// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal, editGoalMetric, logGoalMetric } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { GoalPage } from './GoalPage'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 1, 1, 12, 0)) // Sunday 1 February 2026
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

it('logs a past reading, edits it in place and deletes only after confirmation', async () => {
  const id = await createGoal({ title: 'Read', start_date: '2026-01-01', target_date: null, metric_kind: 'total', metric_target: 10 })
  const page = await render(<GoalPage id={id} />)
  const section = () => document.querySelector('section[aria-label="Metric history"]')!
  await waitFor(() => !!section(), 'history')
  const field = (label: string) => (section().querySelector('li form') ?? section()).querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
  const button = (label: string, root: Element = section()) => [...root.querySelectorAll('button')].find((b) => b.textContent === label)!
  expect(field('Date').value).toBe('2026-02-01')
  expect(field('Date').max).toBe('2026-02-01')
  await type(field('Date'), '2026-01-15')
  await type(field('Value'), '3')
  await type(field('Note (optional)'), 'Novel')
  await click(button('Log entry'))
  await waitFor(() => !!section().querySelector('li'), 'new entry')
  const [entry] = await db.goalMetricEntries.toArray()
  expect(entry).toMatchObject({ date: '2026-01-15', value: 3, note: 'Novel' })
  await click(button('Edit'))
  expect(document.activeElement).toBe(field('Date'))
  await type(field('Date'), '2026-01-16')
  await type(field('Value'), '0')
  await type(field('Note (optional)'), 'Correction')
  await click(button('Save'))
  await waitFor(() => section().textContent!.includes('Correction'), 'saved')
  expect(await db.goalMetricEntries.toArray()).toMatchObject([{ id: entry.id, created_at: entry.created_at, value: 0, date: '2026-01-16', note: 'Correction' }])
  await click(button('Edit'))
  await click(button('Delete'))
  const dialog = document.querySelector('[role="alertdialog"]')!
  expect((await db.goalMetricEntries.get(entry.id))?.deleted_at).toBeFalsy()
  await click(button('Delete', dialog))
  await waitFor(() => !section().querySelector('li'), 'removed')
  expect((await db.goalMetricEntries.get(entry.id))?.deleted_at).toBeTruthy()
  await page.unmount()
})

it('logs and edits durations in whole minutes and displays hours in the chart', async () => {
  const id = await createGoal({ title: 'Sleep', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_unit: 'h:mm', metric_target: 480 })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!document.querySelector('[data-goal-chart]'), 'chart')
  const history = document.querySelector('section[aria-label="Metric history"]')!
  const input = (part: string) => history.querySelector<HTMLInputElement>(`input[name="reading-${part}"]`)!
  const button = (label: string) => [...history.querySelectorAll('button')].find((b) => b.textContent === label)!
  await type(input('hours'), '7')
  await type(input('minutes'), '30')
  await click(button('Log entry'))
  await waitFor(() => history.textContent!.includes('7h 30m'), 'duration')
  expect((await db.goalMetricEntries.toArray())[0].value).toBe(450)
  expect(document.querySelector('[data-goal-target-label]')?.textContent).toBe('8h')
  expect(document.querySelector('[data-goal-status]')?.textContent).toContain('7h 30m')
  await click(button('Edit'))
  const hours = history.querySelector<HTMLInputElement>('li input[name="reading-hours"]')!
  expect(hours.value).toBe('7')
  await type(hours, '25')
  await click(button('Save'))
  await waitFor(() => history.textContent!.includes('25h 30m'), 'edited duration')
  expect((await db.goalMetricEntries.toArray())[0].value).toBe(1530)
  await page.unmount()
})

it('preserves the current draft when switching between numeric and duration targets', async () => {
  const id = await createGoal({ title: 'Sleep', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_unit: 'min', metric_target: 10 })
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!document.querySelector('[data-goal-page]'), 'page')
  await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Edit')!)
  const form = document.querySelector('[data-goal-form]')!
  const toggle = () => [...form.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].at(-1)!
  const target = () => form.querySelectorAll<HTMLInputElement>('input[type="number"]')[1]
  await type(target(), '480')
  await click(toggle())
  expect(form.querySelector<HTMLInputElement>('[name="target-hours"]')?.value).toBe('8')
  await type(form.querySelector<HTMLInputElement>('[name="target-minutes"]')!, '15')
  await click(toggle())
  expect(target().value).toBe('495')
  await type(target(), '7.5')
  expect(toggle().disabled).toBe(true)
  await page.unmount()
})

it('queues only the edited field when another edit changed the reading underneath', async () => {
  const goal = await createGoal({ title: 'Steps', start_date: '2026-01-01', target_date: null, metric_kind: 'total' })
  const id = await logGoalMetric(goal, '2026-01-10', 100)
  const original = (await db.goalMetricEntries.get(id))!
  await editGoalMetric(original, '2026-01-10', 150, '')
  await db.outbox.clear()
  await editGoalMetric(original, '2026-01-10', 100, '')
  expect(await db.outbox.count()).toBe(0)
  await editGoalMetric(original, '2026-01-10', 100, 'Morning')
  expect(await db.goalMetricEntries.get(id)).toMatchObject({ value: 150, note: 'Morning' })
  expect(await db.outbox.toArray()).toMatchObject([{ entityId: id, field: 'note' }])
})

it('deletes an automatic reading with an Undo (PR #78 review)', async () => {
  const { MetricHistory } = await import('./MetricHistory')
  const { bulkToast } = await import('../bulk/toastStore')
  const id = await createGoal({ title: 'Inbox', start_date: '2026-01-01', target_date: null, metric_kind: 'latest', metric_target: 0 })
  const entryId = await logGoalMetric((await db.goals.get(id))!, '2026-01-31', 7)
  const goal = (await db.goals.get(id))!
  const entry = (await db.goalMetricEntries.get(entryId))!
  const r = await render(<MetricHistory goal={goal} entries={[entry]} today="2026-02-01" recordable={false} />)
  const del = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Delete')!
  await click(del)
  await waitFor(async () => !!(await db.goalMetricEntries.get(entryId))?.deleted_at, 'deleted')
  await waitFor(() => bulkToast()?.label === 'Deleted the reading' && !!bulkToast()?.undoId, 'an Undo toast')
  await r.unmount()
})
