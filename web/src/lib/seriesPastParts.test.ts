// "Also past ones" with a part choice on a timed series (PR 225 follow-up): an earlier
// piece drops its time and takes the part as a pair, as the series does, and its open
// records follow; a piece with its own part keeps its time.
import { describe, expect, it } from 'vitest'
import { occurrenceId } from './ids'
import { planPast } from './seriesPast'
import type { Task } from './types'

const base = { title: 'Stretch', description: '', labels: [], project_id: null, section_id: null, priority: 0, completed_at: null, deleted_at: null, series_id: null, occurrence_date: null } as unknown as Task
const old = { ...base, id: 'old', recurrence: 'every day until 2027-03-14', due: { date: '2027-03-01', time: '09:00' }, day_part: 'morning', evening: false, split_from: null } as Task
const series = { ...base, id: 'new', recurrence: 'every day', due: { date: '2027-03-15', time: '09:00' }, day_part: 'morning', evening: false, split_from: { series: 'old', date: '2027-03-15' } } as Task
const open = { ...old, id: occurrenceId('old', '2027-03-10'), recurrence: null, split_from: null, series_id: 'old', occurrence_date: '2027-03-10', due: { date: '2027-03-10', time: '09:00' } } as Task
// Shift+E on the series: its time goes and it moves to Evening.
const patch = { due: { date: '2027-03-15' }, day_part: null, evening: true }

describe('Also past ones with a part', () => {
  it('an earlier piece and its open records drop their time and take the part', () => {
    const changes = planPast(series, patch, [old, series, open])
    expect(changes.find((c) => c.entityId === 'old')?.patch).toEqual({ due: { date: '2027-03-01' }, day_part: null, evening: true })
    expect(changes.find((c) => c.entityId === occurrenceId('old', '2027-03-10'))?.patch).toMatchObject({ due: { date: '2027-03-10' }, day_part: null, evening: true })
  })

  it('the same part: a record with its own part keeps its time (PR 228 review)', () => {
    const morning = { due: { date: '2027-03-15' }, day_part: 'morning', evening: false }
    const rec = occurrenceId('old', '2027-03-10')
    const changes = planPast(series, morning, [old, series, { ...open, day_part: 'afternoon' } as Task])
    expect(changes.find((c) => c.entityId === 'old')?.patch).toEqual({ due: { date: '2027-03-01' }, day_part: 'morning', evening: false })
    expect(changes.find((c) => c.entityId === rec)).toBeUndefined()
  })

  it('an earlier piece with its own part keeps its time', () => {
    const own = { ...old, day_part: 'afternoon' } as Task
    const changes = planPast(series, patch, [own, series, { ...open, day_part: 'afternoon' } as Task])
    expect(changes.find((c) => c.entityId === 'old')).toBeUndefined()
  })
})
