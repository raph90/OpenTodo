import { expect, it } from 'vitest'
import { checkInItems } from './planCheckIn'
import { dayNote } from '../habits/dayNoteStore'
import type { PlanItem } from '../../lib/goalPlan'
import type { Task } from '../../lib/types'

// PR 192 review: a check-in moved to another day keeps its record's own day for its note.
it('Note… on a moved check-in opens the note of its occurrence date, shown on the day it sits', () => {
  const series = { id: 's1', title: 'Gym', habit: true } as unknown as Task
  const task = { id: 'r1', title: 'Gym', series_id: 's1', occurrence_date: '2026-10-14', due: { date: '2026-10-15' } } as unknown as Task
  const item = { task, day: '2026-10-15', status: 'pending' } as unknown as PlanItem
  const note = checkInItems({ mark: 'open', series }, item, '2026-10-15').find((i) => 'label' in i && i.label === 'Note…')
  ;(note as { onSelect: () => void }).onSelect()
  expect(dayNote.get()).toMatchObject({ seriesId: 's1', date: '2026-10-15', occurrenceDate: '2026-10-14' })
})
