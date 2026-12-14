// @vitest-environment happy-dom
// Two surfaces mounting the day-note host draw one dialog (review of #66).
import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { act } from 'react'
import { createTask, updateTask } from '../../lib/ops'
import { render, waitFor } from '../../ui/test-utils'
import { DayNoteHost } from './DayNoteDialog'
import { dayNote } from './dayNoteStore'

it('two mounted hosts draw the open note once', async () => {
  const h = await createTask({ title: 'Read', recurrence: 'every day', due: { date: '2026-11-11' } })
  await updateTask(h, { habit: true })
  const r = await render(<><DayNoteHost /><DayNoteHost /></>)
  act(() => dayNote.set({ seriesId: h, date: '2026-11-11' }))
  await waitFor(() => !!document.querySelector('[data-testid="day-note"]'), 'the note dialog')
  expect(document.querySelectorAll('[data-testid="day-note"]').length).toBe(1)
  await r.unmount()
})
