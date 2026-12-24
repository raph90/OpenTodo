// @vitest-environment happy-dom
// Start with Today in Upcoming (OpenSpec change upcoming-start-with-today): off by
// default; the menu item turns it on for the account with one synced op, and Upcoming
// then opens with Today's own groups before Tomorrow. Today itself is unchanged.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { setTodayLimit } from '../lib/closedListPrefs'
import { saveDurationFilter } from '../lib/filters'
import { setDateTime } from '../lib/dates'
import { saveQueryFilter, UPCOMING_FILTER_KEY } from '../lib/deviceFilters'
import { setHabitsOn } from '../lib/habitPrefs'
import { occurrenceId } from '../lib/ids'
import { createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { setUpcomingStartsWithToday, USER_PREFS_ID } from '../lib/userPrefs'
import { click, key, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  useDatabase(`upcoming-today-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'MD', hour12: false, weekStart: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const groupKeys = (root: Element) => [...root.querySelectorAll('[data-group]')].map((e) => e.getAttribute('data-group'))

describe('Start with Today in Upcoming', () => {
  it('is off by default; turned on, Upcoming leads with Earlier and Today, and the choice is one synced preference', async () => {
    await createTask({ title: 'Late', due: { date: '2026-10-12' } })
    await createTask({ title: 'Now', due: { date: '2026-10-14' } })
    await createTask({ title: 'Dentist', due: { date: '2026-10-15' } })
    const r = await render(<TaskListView route={{ view: 'upcoming' }} />)
    await waitFor(() => r.container.textContent!.includes('Dentist'))
    expect(r.container.textContent).not.toContain('Late')
    expect(groupKeys(r.container)).toEqual(['2026-10-15'])

    await click(r.container.querySelector('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => document.querySelector('[data-upcoming-today-toggle]') !== null, 'the menu item')
    expect(document.querySelector('[data-upcoming-today-toggle]')!.getAttribute('aria-checked')).toBe('false')
    await click(document.querySelector('[data-upcoming-today-toggle]')!)
    await waitFor(() => r.container.textContent!.includes('Late'), 'Today’s tasks')
    expect(groupKeys(r.container)).toEqual(['earlier', 'today', '2026-10-15'])
    expect((await db.userPrefs.get(USER_PREFS_ID))?.upcoming_today).toBe('on')
    await r.unmount()

    // Today itself is unchanged.
    const today = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => today.container.textContent!.includes('Now'))
    expect(today.container.textContent).not.toContain('Dentist')
    expect(groupKeys(today.container)).toEqual(['earlier', 'today'])
    await today.unmount()
  })
})

describe('habit rows in Upcoming', () => {
  const today = '2026-10-14'
  const tomorrow = '2026-10-15'
  const row = (id: string) => document.querySelector<HTMLElement>(`li[data-task-id="${id}"]`)
  const check = (id: string) => row(id)?.querySelector<HTMLButtonElement>('[data-entry-check]')
  const open = () => render(<TaskListView route={{ view: 'upcoming' }} />)

  async function habit(date = today) {
    const id = await createTask({ title: 'Stretch', due: { date }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    return id
  }

  async function movedEntry(id: string, date: string) {
    const moved = occurrenceId(id, '2026-10-13')
    await db.tasks.put({ ...(await db.tasks.get(id))!, id: moved, series_id: id, occurrence_date: '2026-10-13', due: { date }, priority: 1, habit: false, recurrence: null })
    return moved
  }

  it('checks in today and leaves future rows with their task controls', async () => {
    await setUpcomingStartsWithToday(true)
    const id = await habit()
    const moved = await movedEntry(id, tomorrow)
    const early = await habit(tomorrow)
    await updateTask(early, { deadline: '2026-10-13' })
    const r = await open()
    await waitFor(() => !!row(id) && !!row(moved) && !!row(early))
    expect(check(early)).toBeNull()
    expect(check(moved)).toBeNull()
    await waitFor(() => !!check(id), 'check in today')
    await click(check(id)!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(id, today)))?.completed_at)
    await waitFor(() => !!row(id)?.closest(`[data-group="${tomorrow}"]`), 'series advanced')
    expect(check(id)).toBeNull()
    expect(row(moved)).not.toBeNull()
    expect((await db.tasks.get(moved))?.completed_at).toBeNull()
    await r.unmount()
  })

  it('moves the keyboard highlight from the habit to the next task', async () => {
    await setUpcomingStartsWithToday(true)
    const id = await habit()
    const next = await createTask({ title: 'Call', due: { date: tomorrow } })
    const r = await open()
    try {
      await waitFor(() => !!check(id) && !!row(next))
      await key(document.body, 'j')
      expect(row(id)?.getAttribute('aria-current')).toBe('true')
      expect(row(id)?.classList.contains('row-selected')).toBe(true)
      await key(document.body, 'j')
      expect(row(id)?.hasAttribute('aria-current')).toBe(false)
      expect(row(id)?.classList.contains('row-selected')).toBe(false)
      expect(row(next)?.getAttribute('aria-current')).toBe('true')
    } finally { await r.unmount() }
  })

  it('selects the series without also selecting its entry moved to today', async () => {
    await setUpcomingStartsWithToday(true)
    const id = await habit()
    const moved = await movedEntry(id, today)
    const r = await open()
    await waitFor(() => !!row(id))
    expect(row(moved)).toBeNull()
    await waitFor(() => !!check(id))
    await act(async () => { row(id)!.querySelector('[data-entry-open]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })) })
    await waitFor(() => !!row(id)?.hasAttribute('data-ticked'))
    expect(row(moved)).toBeNull()
    expect(await db.tasks.get(occurrenceId(id, today))).toBeUndefined()
    await r.unmount()
  })

  it('does not spend the only slot on an entry represented by its habit', async () => {
    await setUpcomingStartsWithToday(true)
    await setTodayLimit(1)
    const id = await habit()
    const moved = await movedEntry(id, today)
    const next = await createTask({ title: 'Call', due: { date: today }, priority: 2 })
    const r = await open()
    try {
      await waitFor(() => !!check(id))
      expect(row(moved)).toBeNull()
      expect(row(next)?.closest('[data-group="today"]')).toBeTruthy()
      expect(groupKeys(r.container)).not.toContain('waiting')
    } finally { await r.unmount() }
  })

  it.each(['duration', 'query'])('keeps the slot occupied when a %s filter hides its task', async (filter) => {
    await setUpcomingStartsWithToday(true)
    await setTodayLimit(1)
    await createTask({ title: 'Write', due: { date: today }, priority: 1, estimate_minutes: 60 })
    await createTask({ title: 'Call', due: { date: today }, priority: 2, estimate_minutes: 10 })
    if (filter === 'duration') saveDurationFilter('upcoming', 'quick')
    else await saveQueryFilter(UPCOMING_FILTER_KEY, 'p2')
    const r = await open()
    try {
      await waitFor(() => groupKeys(r.container).includes('waiting') && !r.container.textContent?.includes('Write'))
      expect(r.container.querySelector('[data-group="today"] [data-task-id]')).toBeNull()
    } finally { await r.unmount() }
  })

  it('shows a moved entry when the filter omits its series', async () => {
    await setUpcomingStartsWithToday(true)
    await saveQueryFilter(UPCOMING_FILTER_KEY, 'p1')
    const id = await habit()
    const moved = await movedEntry(id, today)
    const r = await open()
    await waitFor(() => !!row(moved) && !row(id))
    expect(check(moved)).toBeNull()
    await r.unmount()
  })

  it('keeps shared habits read-only for viewers', async () => {
    await setUpcomingStartsWithToday(true)
    const project = await createProject({ name: 'Health' })
    const id = await createTask({ title: 'Read', project_id: project, due: { date: today }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'someone', members: [] } as never)
    const r = await open()
    await waitFor(() => !!check(id))
    expect(check(id)?.disabled).toBe(true)
    // The day order belongs to the viewer. upcomingDrag covers the date and project boundaries.
    expect(row(id)?.hasAttribute('data-draggable')).toBe(true)
    check(id)?.click()
    expect(await db.tasks.get(id)).toMatchObject({ project_id: project, due: { date: today }, completed_at: null })
    await r.unmount()
  })

  it('shows only the future entry when Start with Today is off', async () => {
    const id = await habit()
    const moved = await movedEntry(id, tomorrow)
    const r = await open()
    await waitFor(() => !!row(moved))
    expect(row(id)).toBeNull()
    expect(check(moved)).toBeNull()
    await r.unmount()
  })

  it('leaves both tasks when Habits is off', async () => {
    await setUpcomingStartsWithToday(true)
    await setHabitsOn(false)
    const id = await habit()
    const moved = await movedEntry(id, today)
    const r = await open()
    await waitFor(() => !!row(id) && !!row(moved))
    expect(check(id)).toBeNull()
    await r.unmount()
  })
})
