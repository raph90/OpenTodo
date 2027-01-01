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
    const out = searchableEvents([...weekly, ...past], '2027-01-01')
    expect(out.map((x) => [x.ev.summary, x.day])).toEqual([['Standup', '2027-01-04'], ['Course', '2026-12-09']])
  })

  it('leaves out events without a title', () => {
    const out = searchableEvents([ev('a', '2027-01-05'), ev('c', '2027-01-07', { summary: ' ' })], '2027-01-01')
    expect(out.map((x) => x.ev.id)).toEqual(['a'])
  })

  it('picks by the viewer’s local time: the earliest ahead, the latest of an ended series', () => {
    // 10:00 in Tokyo is 01:00 in London, before 09:00 London on the same day.
    const ahead = [ev('late', '2027-01-05', { uid: 's', start: { date: '2027-01-05', time: '09:00', tz: 'Europe/London' } }), ev('early', '2027-01-05', { uid: 's', start: { date: '2027-01-05', time: '10:00', tz: 'Asia/Tokyo' } })]
    expect(searchableEvents(ahead, '2027-01-01', 'Europe/London').map((x) => x.ev.id)).toEqual(['early'])
    const ended = [ev('am', '2026-12-10', { uid: 'x', start: { date: '2026-12-10', time: '08:00' } }), ev('pm', '2026-12-10', { uid: 'x', start: { date: '2026-12-10', time: '17:00' } })]
    expect(searchableEvents(ended, '2027-01-01').map((x) => x.ev.id)).toEqual(['pm'])
  })
})
