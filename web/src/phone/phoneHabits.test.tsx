// @vitest-environment happy-dom
// The Habits screen on a phone (OpenSpec change habits-complete, task 3.1): the ring
// checks in and takes back, an earlier day lists its habits and fixes a missed day,
// a hold opens the row's actions, and the desktop screen stays from 768 px.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { occurrenceId } from '../lib/ids'
import { instanceId } from '../lib/habitInstances'
import { completeTask, createTask, resetDeviceId, updateTask } from '../lib/ops'
import type { User } from '../lib/types'
import { click, minWidthPx, render, waitFor } from '../ui/test-utils'
import { resetPanel } from '../app/panel'
import { navigate } from '../app/router'
import { Shell } from '../app/Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
let width = 390
const original = window.matchMedia

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0)) // Wednesday 11 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  width = 390
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width') ? minWidthPx(q) <= width : false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.useRealTimers(); window.matchMedia = original; vi.unstubAllGlobals() })

async function habit(title: string, rule: string, due: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const ring = (id: string) => document.querySelector<HTMLElement>(`[data-phone-habit="${id}"] [data-check-in]`)
const meta = () => document.querySelector('[data-phone-head] [data-page-meta]')?.textContent ?? ''

async function open() {
  navigate({ view: 'habits' })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector('[data-phone-habits]'), 'the phone Habits screen')
  return r
}

describe('Habits on a phone', () => {
  it('clears yesterday’s local mark on its original occurrence', async () => {
    const date = '2026-11-11'
    const id = await habit('Read', 'every day', date, { due: { date, time: '05:00', tz: 'Asia/Tokyo' } })
    await completeTask(id, { today: date })
    const r = await open()
    await click(document.querySelector<HTMLElement>('[data-strip-day="2026-11-10"]')!)
    await waitFor(() => ring(id)?.getAttribute('aria-pressed') === 'true', 'yesterday checked')
    await click(ring(id)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(id, date)))?.deleted_at, 'original occurrence cleared')
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-11-12')
    await r.unmount()
  })

  it('Check in with a thumb, and take it back with a second tap', async () => {
    const read = await habit('Read', 'every day', '2026-11-11', { evening: true })
    await habit('Run', 'every mon, wed, fri', '2026-11-11')
    const r = await open()
    await waitFor(() => !!ring(read) && meta() === '0 of 2 today', 'the rows and the progress')
    // New habit is the round add button, not the bar (phone-steady-places D1); the strip has seven days ending today, today chosen.
    expect(document.querySelector('[data-phone-header] [data-new-habit]')).toBeNull()
    expect(document.querySelector('[data-add-button="habit"]')?.getAttribute('aria-label')).toBe('New habit')
    await click(document.querySelector('[data-add-button="habit"]')!)
    await waitFor(() => !!document.querySelector('[data-habit-form]'), 'the New habit form')
    const days = [...document.querySelectorAll<HTMLElement>('[data-strip-day]')]
    expect(days.map((d) => d.dataset.stripDay)).toEqual(['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'])
    expect(days.at(-1)!.getAttribute('aria-pressed')).toBe('true')
    await click(ring(read)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.completed_at, 'checked in')
    await waitFor(() => ring(read)!.getAttribute('aria-pressed') === 'true' && meta() === '1 of 2 today', 'pressed and counted')
    await click(ring(read)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.deleted_at, 'taken back')
    await waitFor(() => ring(read)!.getAttribute('aria-pressed') === 'false' && meta() === '0 of 2 today', 'due again')
    expect((await db.tasks.get(read))!.due?.date).toBe('2026-11-11')
    await r.unmount()
  })

  it('Fix yesterday: an earlier day lists its habits, and the ring sets the day without moving the habit', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-09')
    await completeTask(stretch, { today: '2026-11-09' })
    await updateTask(stretch, { due: { date: '2026-11-11' } }) // the 10th was missed
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-11')
    const r = await open()
    await waitFor(() => !!ring(stretch), 'the rows')
    await click(document.querySelector<HTMLElement>('[data-strip-day="2026-11-10"]')!)
    // Run did not repeat on Tuesday and has no history then: it is not listed.
    await waitFor(() => !document.querySelector(`[data-phone-habit="${run}"]`) && meta() === '0 of 1', 'yesterday')
    expect(ring(stretch)!.querySelector('[data-ring]')!.getAttribute('data-ring')).toBe('missed')
    await click(ring(stretch)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-10')))?.completed_at, 'yesterday done')
    await waitFor(() => meta() === '1 of 1', 'counted')
    expect((await db.tasks.get(stretch))!.due?.date).toBe('2026-11-11')
    await r.unmount()
  })

  it('An overdue habit is listed on its own day and the days after it, and the ring sets them', async () => {
    // Kept on Sunday, then not since Monday: a habit with no record yet has no missed days (fork: habit-overdue-today).
    const stretch = await habit('Stretch', 'every day', '2026-11-08')
    await completeTask(stretch, { today: '2026-11-08' })
    const r = await open()
    await waitFor(() => !!ring(stretch), 'the rows')
    await click(document.querySelector<HTMLElement>('[data-strip-day="2026-11-10"]')!)
    await waitFor(() => !!ring(stretch), 'listed on Tuesday')
    await click(ring(stretch)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-10')))?.completed_at, 'Tuesday done')
    expect((await db.tasks.get(stretch))!.due?.date).toBe('2026-11-09')
    await click(document.querySelector<HTMLElement>('[data-strip-day="2026-11-09"]')!)
    await waitFor(() => !!ring(stretch), 'listed on Monday')
    await click(ring(stretch)!)
    await waitFor(async () => (await db.tasks.get(stretch))!.due?.date === '2026-11-11', 'due today')
    expect((await db.tasks.get(occurrenceId(stretch, '2026-11-09')))?.completed_at).toBeTruthy()
    await r.unmount()
  })

  it('A hold opens the row\'s actions with Skip this day, Mark as failed, Open and Edit', async () => {
    const read = await habit('Read', 'every day', '2026-11-11', { habit_tiny: 'One page' })
    const r = await open()
    await waitFor(() => !!ring(read), 'the row')
    // The hold's menu is also a button for a keyboard or a screen reader.
    await click(document.querySelector<HTMLElement>(`[data-phone-habit="${read}"] [aria-haspopup]`)!)
    await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((x) => x.textContent?.trim())
    expect(items).toEqual(['Check in', 'Log the tiny version: One page', 'Skip this day', 'Mark as failed', 'Open', 'Edit…'].map((s) => expect.stringContaining(s)))
    await r.unmount()
  })

  it('From 768 px: the desktop screen', async () => {
    await habit('Read', 'every day', '2026-11-11')
    navigate({ view: 'habits' })
    width = 1024
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-habits-page]'), 'the screen')
    expect(document.querySelector('[data-phone-habits]')).toBeNull()
    await r.unmount()
  })
})

describe('a habit with times on a phone (habit-times D6)', () => {
  it('the ring fills by today\'s share and checks in the next instance; the week reads "2 of 3"; the menu acts on the next', async () => {
    const h = await habit('Stretch', 'every day', '2026-11-09', { habit_times: ['09:00', '13:00', '18:00'] })
    const { checkInInstance } = await import('../lib/habitInstanceActions')
    await checkInInstance(h, '09:00', false, { today: '2026-11-10' })
    await checkInInstance(h, '13:00', false, { today: '2026-11-10' })
    await checkInInstance(h, '09:00', false, { today: '2026-11-11' })
    const r = await open()
    await waitFor(() => !!ring(h)?.querySelector('[data-ring="partial"]'), 'the share-filled ring')
    const yesterday = document.querySelector<HTMLElement>(`[data-phone-habit="${h}"] [data-thread] [aria-label*="10 November"]`)!
    expect(yesterday.getAttribute('aria-label')).toContain('2 of 3')
    await click(ring(h)!)
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '13:00')))?.outcome === 'done', 'the next instance')
    expect((await db.tasks.get(occurrenceId(h, '2026-11-11')))?.completed_at ?? null).toBeNull()
    const trigger = document.querySelector<HTMLElement>(`[data-phone-habit="${h}"] button.sr-only, [data-phone-habit="${h}"] .sr-only`)!
    await click(trigger.closest('button') ?? trigger)
    const item = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes(label)) ?? null
    await waitFor(() => !!item('Check in next'), 'the instance menu')
    await r.unmount()
  })

  it('a habit with times not due today checks in early from the ring, writing no instance', async () => {
    const h = await habit('Stretch', 'every mon', '2026-11-16', { habit_times: ['09:00', '13:00', '18:00'] })
    const r = await open()
    await waitFor(() => !!ring(h), 'the row')
    await click(ring(h)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(h, '2026-11-11')))?.completed_at, 'recorded today')
    expect((await db.tasks.get(h))?.due?.date).toBe('2026-11-16')
    expect(await db.tasks.get(occurrenceId(h, '2026-11-16'))).toBeUndefined()
    expect(await db.habitInstances.count()).toBe(0)
    await r.unmount()
  })
})

// The week's change shows on a phone's habit row too (review of #68).
describe('the week\'s change on a phone', () => {
  it('a habit due since last week shows its change beside its measure', async () => {
    const read = await habit('Read', 'every day', '2026-11-02')
    for (const d of ['02', '03', '04', '09', '10']) await completeTask(read, { today: `2026-11-${d}` })
    const r = await open()
    await waitFor(() => !!document.querySelector(`[data-phone-habit="${read}"] [data-trend]`), 'the change')
    await r.unmount()
  })
})

// Skipped or failed today fold into their own group on the phone too (today-habit-deck D7).
describe('Skipped / Failed on a phone', () => {
  it('lists a skipped and a failed habit apart from a kept one', async () => {
    const { skipToday } = await import('../lib/habitActions')
    const read = await habit('Read', 'every day', '2026-11-11')
    await completeTask(read, { today: '2026-11-11' })
    const run = await habit('Run', 'every day', '2026-11-11')
    await skipToday(run, { today: '2026-11-11' })
    const journal = await habit('Journal', 'every day', '2026-11-11')
    await skipToday(journal, { today: '2026-11-11', failed: true })
    const r = await open()
    const group = (k: string) => document.querySelector<HTMLElement>(`[data-habit-group="${k}"]`)
    await waitFor(() => !!group('settled') && !!group('done'), 'the groups')
    await click(group('settled')!.querySelector<HTMLElement>('button')!)
    await waitFor(() => !!group('settled')!.querySelector(`[data-phone-habit="${journal}"]`), 'unfolded')
    expect(group('settled')!.querySelector(`[data-phone-habit="${run}"]`)).not.toBeNull()
    expect(group('settled')!.querySelector(`[data-phone-habit="${read}"]`)).toBeNull()
    await r.unmount()
  })

  it('lists no activities, only habits (habits-no-activity-chips)', async () => {
    const { createActivity } = await import('../lib/activityActions')
    const read = await habit('Read', 'every day', '2026-11-11')
    await createActivity({ title: 'Coffee', unit: '', serving: 1 })
    const r = await open()
    await waitFor(() => !!ring(read), 'the habit')
    expect(document.querySelector('[data-activity-chips], [data-activity-chip]')).toBeNull()
    expect(document.querySelector('[data-phone-habits]')!.textContent).not.toContain('Coffee')
    await r.unmount()
  })
})
