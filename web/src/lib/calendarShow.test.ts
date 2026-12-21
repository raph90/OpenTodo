// The Show menu's kinds (fork: calendar-show-filter).
import { describe, expect, it } from 'vitest'
import { calendarShow, parseHidden, showKindOf } from './calendarShow'

const series = new Map([['gym', { habit: true }], ['bins', { habit: false }]])
const seriesOf = (id: string) => series.get(id)

describe('calendarShow', () => {
  it('names a task, a repeating task and its occurrence, and a habit with its check-in', () => {
    expect(showKindOf({ habit: false, recurrence: null, series_id: null }, seriesOf)).toBe('tasks')
    expect(showKindOf({ habit: false, recurrence: 'every week', series_id: null }, seriesOf)).toBe('repeating')
    expect(showKindOf({ habit: false, recurrence: null, series_id: 'bins' }, seriesOf)).toBe('repeating')
    expect(showKindOf({ habit: true, recurrence: 'every day', series_id: null }, seriesOf)).toBe('habits')
    expect(showKindOf({ habit: false, recurrence: null, series_id: 'gym' }, seriesOf)).toBe('habits')
  })
  it('keeps what is shown and drops what is hidden', () => {
    const tasks = [
      { id: 'a', habit: false, recurrence: null, series_id: null },
      { id: 'b', habit: false, recurrence: 'every week', series_id: null },
      { id: 'c', habit: true, recurrence: 'every day', series_id: null },
    ]
    const f = calendarShow(parseHidden('repeating,slots'), seriesOf)
    expect(f.drawn(tasks).map((x) => x.id)).toEqual(['a', 'c'])
    expect(f.projections([{ id: 'p1' }, { id: 'p2', habit: true as const }]).map((x) => x.id)).toEqual(['p2'])
    expect(f.slots).toBe(false)
    expect(f.frames).toBe(true)
  })
  it("drops the hidden kinds' deadlines, and a date left with none", () => {
    const f = calendarShow(parseHidden('tasks'), seriesOf)
    const byDate = new Map([
      ['2026-10-14', [{ id: 'a', habit: false, recurrence: null, series_id: null }, { id: 'b', habit: false, recurrence: 'every week', series_id: null }]],
      ['2026-10-15', [{ id: 'c', habit: false, recurrence: null, series_id: null }]],
    ])
    expect([...f.deadlines(byDate)].map(([d, list]) => [d, list.map((x) => x.id)])).toEqual([['2026-10-14', ['b']]])
  })
  it('reads unknown names as nothing hidden', () => {
    expect([...parseHidden('bogus,habits')]).toEqual(['habits'])
    expect(parseHidden(null).size).toBe(0)
  })
})
