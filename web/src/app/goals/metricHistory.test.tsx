// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal } from '../../lib/goalActions'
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
