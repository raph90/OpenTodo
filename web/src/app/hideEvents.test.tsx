// @vitest-environment happy-dom
// Hiding calendar events (fork: hide-events): Hide this event and Hide every … in an
// event's popover, with Undo; a long press opens the popover; the Hidden events dialog
// lists what is hidden and Show brings it back.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { readEventsHidden } from '../lib/eventVisibility'
import { createTask, resetDeviceId } from '../lib/ops'
import type { CalendarEvent, CalendarSubscription } from '../lib/types'
import { setTodayEventsShown, USER_PREFS_ID } from '../lib/userPrefs'
import { click, render, waitFor } from '../ui/test-utils'
import { bulkToast } from './bulk/toastStore'
import { HiddenEventsDialogHost, openHiddenEvents } from './calendar/HideEvent'
import { resetTodayAgendaFetch } from './calendar/TodayAgenda'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fetchMock = vi.fn(async (url: unknown) =>
  String(url).includes('/api/v1/settings/') ? json({ enabled: false }) : json({ error: { code: 'feeds_disabled', message: 'off' } }, 404))
let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 22, 10, 0))
  useDatabase(`hide-events-${Date.now()}-${n++}`)
  resetDeviceId()
  resetTodayAgendaFetch()
  vi.stubGlobal('fetch', fetchMock)
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const work: CalendarSubscription = { id: 'work', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() }
const ev = (id: string, summary: string, date: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, subscriptionId: 'work', uid: id, summary, location: '', allDay: false, free: false,
  start: { date, time: '11:00' }, end: { date, time: '11:30' }, ...more,
})
const review = ev('review', 'Design review', '2026-10-22')
const standup = ev('standup-22', 'Standup', '2026-10-22', { uid: 'standup', start: { date: '2026-10-22', time: '09:00' }, end: { date: '2026-10-22', time: '09:15' } })
const standupNext = ev('standup-23', 'Standup', '2026-10-23', { uid: 'standup', start: { date: '2026-10-23', time: '09:00' }, end: { date: '2026-10-23', time: '09:15' } })

async function openToday(events: CalendarEvent[]) {
  await db.calendarSubscriptions.bulkPut([work])
  await db.calendarEvents.bulkPut(events)
  await setMeta('calendar.events.window', { from: '2026-09-24', to: '2026-11-19', fetchedAt: Date.now() })
  await setTodayEventsShown(true)
  await createTask({ title: 'Write the report', due: { date: '2026-10-22' } })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector('[data-today-agenda]'))
  return r
}
const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-agenda-event="${id}"]`)
const hidden = async () => readEventsHidden(await db.userPrefs.get(USER_PREFS_ID))

describe('hiding from the popover', () => {
  it('Hide this event takes a one-off out of Today, offers no series, and Undo brings it back', async () => {
    const r = await openToday([review, standup])
    await click(row('review')!)
    await waitFor(() => !!document.querySelector('[data-hide-event="one"]'), 'the hide button')
    expect(document.querySelector('[data-hide-event="series"]')).toBeNull()
    // Its label starts flush with the popover's lines, wrapping from the start (fork: hide-event-align).
    expect(document.querySelector('[data-event-hide]')!.className.split(/\s+/)).toEqual(expect.arrayContaining(['-mx-2.5', 'items-start']))
    expect(document.querySelector('[data-hide-event="one"]')!.className.split(/\s+/)).toEqual(expect.arrayContaining(['justify-start', 'text-start']))
    await click(document.querySelector<HTMLElement>('[data-hide-event="one"]')!)
    await waitFor(() => !row('review'), 'the event gone')
    expect(row('standup-22')).not.toBeNull()
    expect((await hidden()).occurrences).toEqual({ review: '2026-10-22' })
    // The toast renders in the Shell; its Undo is the offer's action.
    const toast = bulkToast()
    expect(toast?.label).toBe('Design review hidden on all devices')
    await act(async () => { toast!.action!.run() })
    await waitFor(() => !!row('review'), 'back after Undo')
    await r.unmount()
  })

  it('restores a hidden occurrence from Today through the shared dialog', async () => {
    const r = await openToday([review, standup])
    await click(row('review')!)
    await waitFor(() => !!document.querySelector('[data-hide-event="one"]'))
    await click(document.querySelector('[data-hide-event="one"]')!)
    await waitFor(() => !row('review'))
    await click(document.querySelector('[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-show-hidden-events]'))
    await click(document.querySelector('[data-show-hidden-events]')!)
    await waitFor(() => !!document.querySelector('[data-show-hidden="o:review"]'))
    await click(document.querySelector('[data-show-hidden="o:review"]')!)
    await waitFor(() => !!row('review'))
    expect((await hidden()).occurrences).toEqual({})
    await r.unmount()
  })

  it('Hide every … hides a repeating event as a series', async () => {
    const r = await openToday([standup, standupNext])
    await click(row('standup-22')!)
    await waitFor(() => !!document.querySelector('[data-hide-event="series"]'), 'the series button')
    expect(document.querySelector('[data-hide-event="series"]')!.textContent).toBe('Hide every “Standup” on all devices')
    await click(document.querySelector<HTMLElement>('[data-hide-event="series"]')!)
    await waitFor(() => !row('standup-22'), 'the event gone')
    expect(await hidden()).toEqual({ occurrences: {}, series: [['work', 'standup']] })
    await r.unmount()
  })

  it('a long press on a touch screen opens the popover', async () => {
    const r = await openToday([review])
    const button = row('review')!
    await act(async () => { button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })) })
    // Held, with no click: the popover opens once the press has lasted.
    await waitFor(() => !!document.querySelector('[data-event-details]'), 'the popover after a long press')
    await r.unmount()
  })
})

describe('the Hidden events dialog', () => {
  it('lists hidden series and events, and Show brings one back', async () => {
    await db.calendarSubscriptions.bulkPut([work])
    await db.calendarEvents.bulkPut([review, standup, standupNext])
    await db.userPrefs.put({ id: USER_PREFS_ID, events_hidden: JSON.stringify({ o: { review: '2026-10-22' }, s: [['work', 'standup']] }) } as never)
    openHiddenEvents()
    const r = await render(<HiddenEventsDialogHost />)
    await waitFor(() => document.querySelectorAll('[data-hidden-row]').length === 2, 'two rows')
    const rows = [...document.querySelectorAll<HTMLElement>('[data-hidden-row]')].map((li) => li.textContent)
    expect(rows[0]).toContain('Standup')
    expect(rows[0]).toContain('Every time')
    expect(rows[1]).toContain('Design review')
    await click(document.querySelector<HTMLElement>('[data-show-hidden="s:work:standup"]')!)
    await waitFor(async () => (await hidden()).series.length === 0, 'the series shown')
    expect((await hidden()).occurrences).toEqual({ review: '2026-10-22' })
    await r.unmount()
  })
})
