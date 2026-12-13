// @vitest-environment happy-dom
// A goal's page charts its real entries against a target line (fork: goal-target-line).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createGoal, logGoalMetric } from '../../lib/goalActions'
import { resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { setGoalsOn } from '../../lib/goalPrefs'
import GoalsScreen from './GoalsScreen'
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

describe('the goal chart', () => {
  it('explains an average from the same readings as the progress card', async () => {
    const id = await createGoal({ title: 'Food', start_date: '2026-01-01', target_date: null, metric_kind: 'average', metric_target: 10 })
    await logGoalMetric(id, '2026-01-28', 7)
    await logGoalMetric(id, '2026-01-30', 9)
    const page = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelector('[data-goal-progress]')?.textContent === '80%', 'average score')
    await click(document.querySelector('[data-goal-calculation]')!)
    const text = document.querySelector('[role="dialog"]')?.textContent
    expect(text).toContain('Average of 2 entries')
    expect(text).toContain('80 pts')
    await page.unmount()
  })

  it('distinguishes readings on the same day by their height', async () => {
    const id = await createGoal({ title: 'Sleep', start_date: '2026-01-01', target_date: null, metric_kind: 'running_average', metric_target: 450, metric_unit: 'h:mm' })
    await logGoalMetric(id, '2026-01-30', 420, '', 1)
    await logGoalMetric(id, '2026-01-30', 480, '', 2)
    const r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelectorAll('[data-goal-point]').length === 2, 'two readings')
    const plot = document.querySelector('[data-goal-svg]')!.parentElement!
    plot.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
    await act(async () => { plot.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 90, clientY: 1 })) })
    expect(document.querySelector('[data-goal-tooltip]')?.textContent).toContain('8h')
    await r.unmount()
  })

  it('connects each sleep log and shows the mean separately from the target', async () => {
    const id = await createGoal({ title: 'Sleep', start_date: null, target_date: null, metric_kind: 'running_average', metric_target: 450, metric_unit: 'h:mm' })
    await logGoalMetric(id, '2026-01-28', 420)
    await logGoalMetric(id, '2026-01-29', 480)
    await logGoalMetric(id, '2026-01-30', 405)
    const r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelectorAll('[data-goal-point]').length === 3, 'three sleep logs')
    expect(document.querySelector('[data-goal-actual]')?.getAttribute('points')?.split(' ')).toHaveLength(3)
    const mean = document.querySelector('[data-goal-mean]')!
    expect(mean.getAttribute('y1')).toBe(mean.getAttribute('y2'))
    expect(document.querySelector('[data-goal-status]')?.textContent).toContain('Average 7h 15m')
    expect(document.querySelector('[data-goal-target-label]')?.textContent).toBe('7h 30m')
    await r.unmount()
  })

  it('draws the entries against the target line, labels the target and says where it stands', async () => {
    const id = await createGoal({ title: 'Lose weight', start_date: '2026-01-01', target_date: '2026-03-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    await logGoalMetric(id, '2026-01-01', 90)
    await logGoalMetric(id, '2026-01-15', 88)
    await logGoalMetric(id, '2026-02-01', 86)
    const r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelectorAll('[data-goal-point]').length === 3, 'three points')

    expect(document.querySelector('[data-goal-target]')).not.toBeNull()
    expect(document.querySelector('[data-goal-actual]')).not.toBeNull()
    expect(document.querySelector('[data-goal-today]')).not.toBeNull()
    expect(document.querySelector('[data-goal-target-label]')?.textContent).toBe('80 kg')
    const status = document.querySelector('[data-goal-status]')!
    expect(status.getAttribute('data-goal-status')).toBe('behind')
    expect(status.textContent).toBe('Today 86 kg · on pace 84.7 kg · 1.3 kg behind pace')
    // The drawing is an image named by the same summary.
    expect(document.querySelector('[data-goal-svg]')?.getAttribute('role')).toBe('img')
    expect(document.querySelector('[data-goal-svg]')?.getAttribute('aria-label')).toContain('Target 80 kg · 1 Mar')
    // A point says its date and value, on focus as on hover.
    const pts = document.querySelectorAll<HTMLButtonElement>('[data-goal-point]')
    expect(pts[1].getAttribute('aria-label')).toBe('15 Jan · 88 kg')
    expect([...pts].filter((p) => p.tabIndex === 0)).toHaveLength(1)
    await click(pts[1])
    expect(document.querySelector('[data-goal-tooltip]')?.textContent).toBe('15 Jan · 88 kg')
    await r.unmount()
  })

  it('charts a goal without a metric in percent from 0 against the pace line', async () => {
    const id = await createGoal({ title: 'Read more', start_date: '2026-01-01', target_date: '2026-03-01' })
    const r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelector('[data-goal-status]') !== null, 'status')
    expect(document.querySelectorAll('[data-goal-point]')).toHaveLength(2)
    expect(document.querySelector('[data-goal-target-label]')?.textContent).toMatch(/^100\s?%$/)
    expect(document.querySelector('[data-goal-status]')?.getAttribute('data-goal-status')).toBe('behind')
    await r.unmount()
  })

  it('keeps the target label left of the Today line when today is near the end, at the edge otherwise', async () => {
    const mk = () => createGoal({ title: 'Lose weight', start_date: '2026-01-01', target_date: '2026-03-01', metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    vi.setSystemTime(new Date(2026, 1, 23, 12, 0)) // 90 % of the range
    let id = await mk()
    await logGoalMetric(id, '2026-02-20', 85)
    let r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelector('[data-goal-target-label]') !== null, 'label')
    const late = document.querySelector<HTMLElement>('[data-goal-target-label]')!
    expect(late.style.right).toMatch(/^calc\(/)
    expect(late.className).not.toContain('inset-e-0')
    await r.unmount()

    vi.setSystemTime(new Date(2026, 0, 25, 12, 0)) // 41 % of the range
    id = await mk()
    r = await render(<GoalPage id={id} />)
    await waitFor(() => document.querySelector('[data-goal-target-label]') !== null, 'label')
    const early = document.querySelector<HTMLElement>('[data-goal-target-label]')!
    expect(early.style.right).toBe('')
    expect(early.className).toContain('inset-e-0')
    await r.unmount()
  })
})

it('shows Ongoing on both screens and switches the entire chart axis', async () => {
  await setGoalsOn(true)
  const id = await createGoal({ title: 'Read', start_date: '2026-01-30', target_date: null })
  await createGoal({ title: 'Race', start_date: '2026-01-01', target_date: '2026-03-01' })
  const list = await render(<GoalsScreen />)
  await waitFor(() => document.body.textContent?.includes('Race') === true, 'goal list')
  expect(document.body.textContent).toContain('Ongoing')
  expect(document.body.textContent).toContain('2026-01-01 → 2026-03-01')
  await list.unmount()
  const page = await render(<GoalPage id={id} />)
  await waitFor(() => !!document.querySelector('[data-goal-x]'), 'axis')
  expect(document.body.textContent).toContain('Ongoing')
  for (const [label, start, end] of [
    ['Week', '26 Jan', '1 Feb'], ['Month', '1 Feb', '28 Feb'],
    ['Quarter', '1 Jan', '31 Mar'], ['Year', '1 Jan', '31 Dec'], ['Whole goal', '30 Jan', '5 Feb'],
  ]) {
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === label)!)
    const ticks = document.querySelectorAll('[data-goal-x] span')
    expect(ticks[0].textContent).toBe(start)
    expect(ticks[ticks.length - 1].textContent).toBe(end)
  }
  await page.unmount()
})
