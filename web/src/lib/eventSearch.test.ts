// Calendar events in Search (calendar-event-search): each series once, at its next time.
import { describe, expect, it } from 'vitest'
import { searchableEvents } from './eventSearch'
import type { CalendarEvent } from './types'

const ev = (id: string, date: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, subscriptionId: 's1', uid: id, summary: 'Dentist', location: '', start: { date, time: '09:00' }, end: { date, time: '10:00' }, allDay: false, free: false, ...over,
})

describe('searchableEvents', () => {
  it('lists a series once, at its next time from today, or at its last when it has ended', () => {
    const weekly = ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'].map((d) => ev(`w-${d}`, d, { uid: 'standup', summary: 'Standup' }))
    const past = ['2026-12-02', '2026-12-09'].map((d) => ev(`p-${d}`, d, { uid: 'course', summary: 'Course' }))
    const out = searchableEvents([...weekly, ...past], new Set(), '2027-01-01')
    expect(out.map((x) => [x.ev.summary, x.day])).toEqual([['Standup', '2027-01-04'], ['Course', '2026-12-09']])
  })

  it('leaves out hidden calendars and events without a title', () => {
    const out = searchableEvents([ev('a', '2027-01-05'), ev('b', '2027-01-06', { subscriptionId: 's2' }), ev('c', '2027-01-07', { summary: ' ' })], new Set(['s2']), '2027-01-01')
    expect(out.map((x) => x.ev.id)).toEqual(['a'])
  })
})
