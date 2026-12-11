// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import type { CalendarSubscription } from '../../lib/types'
import { click, render, type, waitFor } from '../../ui/test-utils'
import NewEventDialog, { newEventFields, newEventInput } from './NewEventDialog'

const cal = (id: string, name: string): CalendarSubscription => ({ id, name, color: '', enabled: true, lastSuccessAt: 1, managed: true, connectionId: 'c1', calendarUrl: `https://x/${id}/`, editEvents: true, caps: { create: true, update: true, delete: true } })
const work = cal('s1', 'Work')
const home = cal('s2', 'Home')

beforeEach(async () => {
  await db.delete()
  await db.open()
  localStorage.clear()
  // Offline, so the create stays queued for the assertions (no request leaves the test).
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
})

describe('newEventFields and newEventInput (calendar-event-create D6, D8)', () => {
  it('newEventFields: 60 minutes from the quarter hour, clamped before midnight; all-day from a date', () => {
    expect(newEventFields({ date: '2026-11-18', start: 14 * 60 }, [work, home], null)).toMatchObject({ calendarId: 's1', date: '2026-11-18', start: '14:00', end: '15:00', allDay: false })
    expect(newEventFields({ date: '2026-11-18', start: 23 * 60 + 30 }, [work], null)).toMatchObject({ start: '23:30', end: '23:59' })
    expect(newEventFields({ date: '2026-11-18' }, [work, home], 's2')).toMatchObject({ calendarId: 's2', allDay: true })
    expect(newEventFields({ date: '2026-11-18' }, [work], 'gone')).toMatchObject({ calendarId: 's1' })
  })

  it('newEventInput: the zone on both points, an exclusive all-day end, nothing without a title or with end before start', () => {
    const f = { title: ' Dentist ', calendarId: 's1', date: '2026-11-18', start: '14:00', end: '15:00', allDay: false }
    expect(newEventInput(f, 'Europe/London')).toEqual({ summary: 'Dentist', start: { date: '2026-11-18', time: '14:00', tz: 'Europe/London' }, end: { date: '2026-11-18', time: '15:00', tz: 'Europe/London' }, allDay: false })
    expect(newEventInput({ ...f, allDay: true }, 'Europe/London')).toEqual({ summary: 'Dentist', start: { date: '2026-11-18' }, end: { date: '2026-11-19' }, allDay: true })
    expect(newEventInput({ ...f, title: '  ' }, 'UTC')).toBeNull()
    expect(newEventInput({ ...f, end: '13:00' }, 'UTC')).toBeNull()
  })
})

describe('NewEventDialog', () => {
  it('creates the event in the chosen calendar and remembers it', async () => {
    await db.calendarSubscriptions.bulkPut([work, home])
    const onClose = vi.fn()
    const r = await render(<NewEventDialog place={{ date: '2026-11-18', start: 9 * 60 }} calendars={[work, home]} onClose={onClose} />)
    const title = r.container.ownerDocument.querySelector<HTMLInputElement>('[data-new-event] input')!
    await type(title, 'Dentist')
    const select = r.container.ownerDocument.querySelector<HTMLSelectElement>('[data-new-event] select')!
    await act(async () => { select.value = 's2'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    await click(r.container.ownerDocument.querySelector<HTMLButtonElement>('[data-new-event] button[type="submit"]')!)
    await waitFor(async () => (await db.eventOutbox.count()) === 1, 'the queued create')
    const [cmd] = await db.eventOutbox.toArray()
    expect(cmd.create).toMatchObject({ calendarUrl: 'https://x/s2/', summary: 'Dentist', start: { date: '2026-11-18', time: '09:00' }, end: { time: '10:00' }, allDay: false })
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem('opentodo.calendar.newEventCalendar')).toBe('s2')
    await r.unmount()
  })
})
