// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal, editGoalMetric, logGoalMetric, setGoalLink, updateGoal } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { GoalForm } from './GoalForm'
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
  await type(field('Value'), '999')
  await key(field('Value'), 'Escape')
  expect(section().querySelector('li form')).toBeNull()
  expect((await db.goalMetricEntries.get(entry.id))?.value).toBe(3)
  await click(button('Edit'))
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

it('leaves automatic and shared readings untouched and links to their source', async () => {
  const { MetricHistory } = await import('./MetricHistory')
  const id = await createGoal({ title: 'Steps', start_date: null, target_date: null, metric_measure_id: 'measure' })
  const entryId = await logGoalMetric(id, '2026-01-31', 7)
  const goal = (await db.goals.get(id))!
  const entry = (await db.goalMetricEntries.get(entryId))!
  for (const props of [{ recordable: false }, { shared: true }]) {
    const page = await render(<MetricHistory goal={goal} entries={[entry]} today="2026-02-01" {...props} />)
    const buttons = [...page.container.querySelectorAll('button')].map((b) => b.textContent)
    expect(buttons).not.toContain('Edit')
    expect(buttons).not.toContain('Delete')
    expect(buttons).not.toContain('Log entry')
    expect(page.container.querySelector('[data-reading-source]')).not.toBeNull()
    expect((await db.goalMetricEntries.get(entryId))?.deleted_at).toBeFalsy()
    await page.unmount()
  }
})

it('deletes an automatic reading at its source with Undo, not from its goal', async () => {
  const { createMeasure } = await import('../../lib/measureActions')
  const { MeasurePage } = await import('./MeasurePage')
  const { bulkToast } = await import('../bulk/toastStore')
  const { undoBatch } = await import('../../lib/undo')
  const measure = await createMeasure({ title: 'Inbox', unit: '', kind: 'automatic', format: 'number', places: 0, direction: 'down', auto_source: 'inbox' })
  const { recordReading } = await import('../../lib/measureActions')
  const id = await recordReading(measure, '2026-01-31', 7)
  const page = await render(<MeasurePage id={measure} />)
  const remove = () => [...document.querySelectorAll<HTMLButtonElement>('[data-measure-history] button')].find((b) => b.textContent === 'Delete')
  await waitFor(() => !!remove(), 'source offers Delete')
  await click(remove()!)
  await waitFor(async () => !!(await db.goalMetricEntries.get(id))?.deleted_at, 'deleted from its source')
  await waitFor(() => bulkToast()?.label === 'Deleted the reading' && !!bulkToast()?.undoId, 'Undo')
  await undoBatch(bulkToast()!.undoId!)
  expect(await db.goalMetricEntries.get(id)).toMatchObject({ value: 7, deleted_at: null })
  await page.unmount()
})

it('edits the displayed relationship even when sync reparents the child before save', async () => {
  const goal = (title: string, parent_id?: string) => createGoal({ title, parent_id, counts_towards_parent: !!parent_id, start_date: null, target_date: null })
  const a = await goal('Parent A'), b = await goal('Parent B'), child = await goal('Child', a)
  const first = await setGoalLink(a, 'subgoal', child, 4)
  const second = await setGoalLink(b, 'subgoal', child, 7)
  const close = vi.fn()
  const form = async () => <GoalForm goal={await db.goals.get(child)} goals={await db.goals.toArray()} links={await db.goalLinks.toArray()} today="2026-02-01" onClose={close} />
  const r = await render(await form())
  await updateGoal(child, { parent_id: b })
  await r.rerender(await form())
  const weight = document.querySelector<HTMLInputElement>('[data-goal-weight]')!
  expect(weight.value).toBe('4')
  await type(weight, '2')
  await click(document.querySelector('[data-goal-save]')!)
  await waitFor(() => close.mock.calls.length > 0, 'save weight')
  expect((await db.goals.get(child))?.parent_id).toBe(b)
  expect((await db.goalLinks.get(second))?.weight).toBe(7)
  expect((await db.goalLinks.get(first))?.weight).toBe(2)
  await r.unmount()
})

async function chooseParent(title: string) {
  const trigger = document.querySelector('[data-goal-form] [data-combobox] button')
  if (trigger) await click(trigger)
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Parent goal"]')!
  await act(async () => input.focus())
  await type(input, title)
  await key(input, 'Enter')
}

it('edits the selected relationship without carrying its weight to a new parent', async () => {
  const goal = (title: string, parent_id?: string) => createGoal({ title, parent_id, counts_towards_parent: !!parent_id, start_date: null, target_date: null })
  const a = await goal('Parent A'), b = await goal('Parent B'), child = await goal('Child', a)
  const link = await setGoalLink(a, 'subgoal', child, 4)
  const page = await render(<GoalPage id={child} />)
  await waitFor(() => !!document.querySelector('[data-goal-page]'), 'page')
  await click([...document.querySelectorAll('button')].find((button) => button.textContent === 'Edit')!)
  const form = document.querySelector('[data-goal-form]')!
  const weight = form.querySelector<HTMLInputElement>('[data-goal-weight]')!
  expect(weight.value).toBe('4')
  await click(form.querySelector('[aria-label="Remove Parent A"]')!)
  await chooseParent('Parent B')
  const next = form.querySelector<HTMLInputElement>('[aria-label="Weight for Parent B"]')!
  expect(next.value).toBe('1')
  await type(next, '2')
  await click(form.querySelector('[data-goal-save]')!)
  await waitFor(async () => (await db.goals.get(child))?.parent_id === null, 'old parent removed')
  expect(await db.goalLinks.get(link)).toMatchObject({ weight: 4 })
  expect((await db.goalLinks.toArray()).find((l) => l.goal_id === b)).toMatchObject({ target_kind: 'goal', target_id: child, weight: 2, deleted_at: null })
  await page.unmount()
})

it('adds a parent by keyboard, cancels without writing and saves only the changed settings', async () => {
  const goal = (title: string) => createGoal({ title, start_date: null, target_date: null })
  const a = await goal('Fitness'), b = await goal('Race'), child = await goal('Run')
  const first = await setGoalLink(a, 'goal', child, 4)
  const close = vi.fn()
  const form = async () => render(<GoalForm goal={await db.goals.get(child)} goals={await db.goals.toArray()} links={await db.goalLinks.toArray()} today="2026-02-01" onClose={close} />)
  const cancelled = await form()
  await chooseParent('Race')
  const field = (name: string) => document.querySelector<HTMLInputElement>(`[aria-label="Weight for ${name}"]`)!
  expect(field('Race').value).toBe('1')
  expect(field('Fitness').value).toBe('4')
  await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
  expect(await db.goalLinks.count()).toBe(1)
  await cancelled.unmount()
  const saved = await form()
  await chooseParent('Race')
  await type(field('Race'), '3')
  await click(document.querySelector('[aria-label="Counts towards Fitness"]')!)
  await setGoalLink(a, 'goal', child, 6)
  await click(document.querySelector('[data-goal-save]')!)
  await waitFor(() => close.mock.calls.length === 2, 'saved')
  expect(await db.goalLinks.get(first)).toMatchObject({ weight: 6, contributes: false })
  expect((await db.goalLinks.toArray()).find((l) => l.goal_id === b)).toMatchObject({ weight: 3, contributes: true })
  await saved.unmount()
})

it('links a goal from Breakdown, excludes ancestors and unlinks only this pair', async () => {
  const goal = (title: string, parent_id?: string) => createGoal({ title, parent_id, start_date: null, target_date: null })
  const top = await goal('Health'), a = await goal('Fitness', top), b = await goal('Race'), child = await goal('Run')
  const first = await setGoalLink(b, 'goal', child, 4)
  const page = await render(<GoalPage id={a} />)
  const section = () => document.querySelector('section[aria-label="Breakdown"]')!
  await waitFor(() => !!section(), 'Breakdown')
  const button = (name: string) => [...section().querySelectorAll('button')].find((b) => b.textContent === name)!
  await click(button('Link…'))
  const choose = async (label: string, value: string) => {
    const select = section().querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!
    await act(async () => { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })) })
  }
  await choose('Link type', 'goal')
  const targets = () => [...section().querySelectorAll<HTMLOptionElement>('select[aria-label="Target"] option')].map((o) => o.value)
  expect(targets()).toContain(child)
  expect(targets()).not.toContain(a)
  expect(targets()).not.toContain(top)
  await choose('Target', child)
  await type(section().querySelector<HTMLInputElement>('[aria-label="Weight"]')!, '2')
  await click(button('Link'))
  const weight = () => section().querySelector<HTMLInputElement>('[aria-label="Weight for Run"]')
  await waitFor(() => weight()?.value === '2', 'linked')
  await type(weight()!, '5')
  await click(button('Save weight'))
  await waitFor(async () => (await db.goalLinks.toArray()).some((l) => l.goal_id === a && l.weight === 5), 'updated')
  await click(button('Remove'))
  await waitFor(() => !weight(), 'unlinked')
  expect(await db.goalLinks.get(first)).toMatchObject({ weight: 4, deleted_at: null })
  expect((await db.goals.get(child))?.deleted_at).toBeNull()
  await page.unmount()
})
