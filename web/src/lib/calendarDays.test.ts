// The Day and Week grids as data (OpenSpec change web-component-structure).
import { describe, expect, it } from 'vitest'
import { calendarDays, calendarOrder } from './calendarDays'
import type { Projection } from './occurrences'
import type { SlotView } from './slots'
import type { CalendarEvent, Task } from './types'

function task(p: Partial<Task> = {}): Task {
  return {
    id: 't', title: 'T', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
    created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...p,
  }
}
const ev = (id: string, start: CalendarEvent['start'], end: CalendarEvent['end'], allDay = false): CalendarEvent => ({ id, subscriptionId: 's', uid: id, summary: id, location: '', start, end, allDay, free: false })

const MON = '2026-10-12', TUE = '2026-10-13'

describe('calendarDays', () => {
  it('puts timed tasks in blocks and date-only tasks in the lane, by priority then position', () => {
    const low = task({ id: 'low', due: { date: MON }, priority: 4, position: 1 })
    const high = task({ id: 'high', due: { date: MON }, priority: 1, position: 2 })
    const timed = task({ id: 'timed', due: { date: MON, time: '09:00' }, estimate_minutes: 30 })
    const tuesday = task({ id: 'tue', due: { date: TUE } })
    const [mon, tue] = calendarDays([MON, TUE], [low, high, timed, tuesday], [])
    expect(mon.lane.map((t) => t.id)).toEqual(['high', 'low'])
    expect([...mon.blocks.keys()]).toEqual(['timed'])
    expect(mon.blocks.get('timed')).toMatchObject({ start: 540, end: 570, estimated: true })
    expect(tue.lane.map((t) => t.id)).toEqual(['tue'])
  })

  it('lays timed events out beside task blocks, lists all-day events, and keeps events out of the keyboard order', () => {
    const timed = task({ id: 'timed', due: { date: MON, time: '09:00' }, estimate_minutes: 60 })
    const lane = task({ id: 'lane', due: { date: MON } })
    const meeting = ev('m', { date: MON, time: '09:30' }, { date: MON, time: '10:30' })
    const holiday = ev('h', { date: MON }, { date: TUE }, true)
    const [mon] = calendarDays([MON], [timed, lane], [meeting, holiday])
    expect([...mon.events.keys()]).toEqual(['event:m'])
    expect(mon.allDay.map((e) => e.id)).toEqual(['h'])
    expect(mon.layout.blocks.map((b) => b.id).sort()).toEqual(['event:m', 'timed'])
    expect(mon.layout.blocks.every((b) => b.overlap)).toBe(true)
    expect(calendarOrder([mon])).toEqual(['lane', 'timed'])
  })
})

// fork: habits-in-slots: a habit whose time falls in a slot is a row of that slot, not a block.
describe('habits in slots', () => {
  const slot = { key: 'slot:s1', slot: { id: 's1', date: MON }, start: 9 * 60, end: 11 * 60, open: [], done: [], estimate: 0, counted: 120, overfull: false, instanceIds: [], instances: { done: 0, total: 0 }, instanceRecords: [] } as unknown as SlotView
  const slots = new Map([[MON, [slot]]])
  const proj = (id: string, time: string, habit = true): Projection => ({ id, seriesId: 's', date: MON, occurrence: MON, title: id, time, estimate_minutes: 15, priority: 4, position: 0, project_id: null, ...(habit ? { habit: true as const } : {}) })

  it('takes a habit task and a habit projection inside the slot\'s time; leaves those outside and other tasks as blocks', () => {
    const habit = task({ id: 'h', habit: true, due: { date: MON, time: '09:30' } } as Partial<Task>)
    const late = task({ id: 'late', habit: true, due: { date: MON, time: '11:00' } } as Partial<Task>)
    const plain = task({ id: 'p', due: { date: MON, time: '10:00' } })
    const [mon] = calendarDays([MON], [habit, late, plain], [], undefined, slots, [proj('i1', '10:15'), proj('i2', '08:00'), proj('r', '10:30', false)])
    expect(mon.slotHabits.get('slot:s1')!.map((x) => [x.id, x.start])).toEqual([['h', 570], ['i1', 615]])
    expect([...mon.blocks.keys()].sort()).toEqual(['late', 'p'])
    expect([...mon.projected.keys()].sort()).toEqual(['i2', 'r'])
    expect(mon.layout.blocks.some((b) => b.id === 'h' || b.id === 'i1')).toBe(false)
  })

  it('a habit\'s day record joins too when the caller names it a habit', () => {
    const record = task({ id: 'rec', series_id: 'h', due: { date: MON, time: '09:30' }, completed_at: 1 })
    const [mon] = calendarDays([MON], [record], [], undefined, slots, [], (x) => x.series_id === 'h')
    expect(mon.slotHabits.get('slot:s1')!.map((x) => x.id)).toEqual(['rec'])
    expect(mon.blocks.has('rec')).toBe(false)
  })

  it('an instance put in a slot is that slot\'s whatever its time, and the count has it once', async () => {
    const { instanceId } = await import('./habitInstances')
    const { slotCount } = await import('./slots')
    const iid = instanceId('gym', MON, '07:00')
    const put = { ...slot, key: 'slot:s2', slot: { id: 's2', date: MON }, start: 16 * 60, end: 17 * 60, instanceIds: [iid], instances: { done: 1, total: 1 }, instanceRecords: [{ id: iid, done: true }] } as unknown as SlotView
    const early: Projection = { ...proj('gym-early', '07:00'), seriesId: 'gym', instance: { seriesId: 'gym', date: MON, time: '07:00', state: 'done' }, done: true } as Projection
    const [mon] = calendarDays([MON], [], [], undefined, new Map([[MON, [slot, put]]]), [early])
    const listed = mon.slotHabits.get('slot:s2')!
    expect(listed.map((x) => x.id)).toEqual(['gym-early'])
    expect(slotCount(put, listed)).toBe('1 of 1 done')
    // A slot that draws none of its instances still counts them.
    expect(slotCount(put, [])).toBe('1 of 1 done')
  })
})
