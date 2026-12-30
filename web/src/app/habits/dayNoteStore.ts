// The day whose note is open (OpenSpec change habit-notes, design D2, D3): Note on a
// past day of the thread or the month grid, or an entry of Check-ins. The dialog is
// one host per screen; module state, so a row deep in a list can open it.
import { createStore } from '../../lib/store'
import type { DayCell } from '../../lib/habits'

export interface DayNoteTarget {
  seriesId: string
  date: string
  occurrenceDate?: string
  source?: 'today'
  /** A goal plan's check-in: that record, whichever piece of a split series it is on. */
  recordId?: string
}

export const dayNote = createStore<DayNoteTarget | null>('dayNote', null)

export function openDayNote(seriesId: string, day: string | DayCell, source?: 'today'): void {
  if (typeof day === 'string') dayNote.set({ seriesId, date: day, source })
  else if (day.occurrenceDate !== null) dayNote.set({ seriesId, date: day.date, occurrenceDate: day.occurrenceDate })
}
