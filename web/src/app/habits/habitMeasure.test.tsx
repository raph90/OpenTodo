// @vitest-environment happy-dom
// Measured habits (OpenSpec change habit-measure, tasks 3.1, 4.1-4.3): the form's
// "Log a number at check-in", the number in the line after a check-in, Undo and take
// back, a past day's number in the day dialog, and the number in the month history.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { setDayValue, uncheckToday } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { undoBatch } from '../../lib/undo'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { bulkToast } from '../bulk/toastStore'
import { resetPanel } from '../panel'
import { HabitPage } from './HabitPage'
import HabitsScreen from './HabitsScreen'
import HabitFormHost from './HabitForm'
import { openHabitForm } from './habitFormStore'
import { closeNote } from './checkInNoteStore'
import { dayNote } from './dayNoteStore'

const originalMedia = window.matchMedia

beforeEach(async () => {
  window.matchMedia = ((media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0)) // Wednesday 11 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  closeNote()
  dayNote.set(null)
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  resetPanel()
})

async function reading(due = '2026-11-11'): Promise<string> {
  const id = await createTask({ title: 'Read in bed', due: { date: due }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_measure: true, habit_unit: 'pages' })
  return id
}
const row = (id: string) => document.querySelector<HTMLElement>(`[data-habit-row="${id}"]`)
const valueLine = () => document.querySelector<HTMLInputElement>('[data-value-line]')

describe('the number after a check-in', () => {
  it('Log pages after checking in: Enter saves 32, Undo removes the 32 and keeps the check-in', async () => {
    const read = await reading()
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!row(read), 'the row')
    const check = row(read)!.querySelector<HTMLElement>(`[data-check-in="${read}"]`)!
    check.focus()
    await click(check)
    await waitFor(() => !!valueLine(), 'the number field')
    const record = occurrenceId(read, '2026-11-11')
    expect((await db.tasks.get(record))!.completed_at).toBeTruthy()
    expect(document.activeElement).not.toBe(valueLine())
    expect(valueLine()!.placeholder).toBe('Pages')
    expect(valueLine()!.getAttribute('aria-label')).toBe('Pages for Read in bed')
    valueLine()!.focus()
    await type(valueLine()!, '32')
    await key(valueLine()!, 'Enter')
    await waitFor(async () => (await db.tasks.get(record))?.habit_value === 32, 'the value')
    await waitFor(() => bulkToast()?.label === 'Value saved', 'the toast')
    await undoBatch(bulkToast()!.undoId!)
    const after = (await db.tasks.get(record))!
    expect(after.habit_value ?? null).toBeNull()
    expect(after.completed_at).toBeTruthy()
    await r.unmount()
  })

  it('Ignore the number: the day is kept with no value', async () => {
    const read = await reading()
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!row(read), 'the row')
    await click(row(read)!.querySelector<HTMLElement>(`[data-check-in="${read}"]`)!)
    await waitFor(() => !!valueLine(), 'the number field')
    valueLine()!.focus()
    await key(valueLine()!, 'Escape')
    await waitFor(() => !valueLine(), 'closed')
    const rec = (await db.tasks.get(occurrenceId(read, '2026-11-11')))!
    expect(rec.completed_at).toBeTruthy()
    expect(rec.habit_value ?? null).toBeNull()
    await r.unmount()
  })

  it('a habit without a measure has no number field', async () => {
    const walk = await createTask({ title: 'Walk', due: { date: '2026-11-11' }, recurrence: 'every day' })
    await updateTask(walk, { habit: true })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!row(walk), 'the row')
    await click(row(walk)!.querySelector<HTMLElement>(`[data-check-in="${walk}"]`)!)
    await waitFor(() => !!document.querySelector('[data-note-line]'), 'the note line')
    expect(valueLine()).toBeNull()
    await r.unmount()
  })
})

describe('values and the day record', () => {
  it('taking back the check-in removes the value; only a kept day takes one', async () => {
    const read = await reading()
    await completeTask(read, { today: '2026-11-11' })
    const record = occurrenceId(read, '2026-11-11')
    await setDayValue(record, 25)
    expect((await db.tasks.get(record))!.habit_value).toBe(25)
    await uncheckToday(read, Date.now(), '2026-11-11')
    expect((await db.tasks.get(record))?.deleted_at).toBeTruthy()
    expect(await setDayValue(record, 10)).toBeNull()
  })

  it('a past day shows its number in the month history and the day dialog edits it', async () => {
    const read = await reading('2026-11-09')
    await completeTask(read, { today: '2026-11-09' })
    await completeTask(read, { today: '2026-11-10' })
    await setDayValue(occurrenceId(read, '2026-11-10'), 18)
    const r = await render(<HabitPage id={read} />)
    await waitFor(() => !!document.querySelector('[data-habit-history] [data-date="2026-11-10"] [data-day-value]'), 'the number in the grid')
    expect(document.querySelector('[data-habit-history] [data-date="2026-11-10"] [data-day-value]')!.textContent).toBe('18')
    expect(document.querySelector('[data-habit-history] [data-date="2026-11-10"]')!.getAttribute('aria-label')).toContain('18 pages')
    dayNote.set({ seriesId: read, date: '2026-11-10' })
    await waitFor(() => !!document.querySelector<HTMLInputElement>('[data-day-value-field]'), 'the dialog field')
    const field = document.querySelector<HTMLInputElement>('[data-day-value-field]')!
    expect(field.value).toBe('18')
    field.focus()
    await type(field, '20')
    await key(field, 'Enter')
    await waitFor(async () => (await db.tasks.get(occurrenceId(read, '2026-11-10')))?.habit_value === 20, 'saved')
    await r.unmount()
  })
})

describe('the habit form', () => {
  it('"Log a number at check-in" with a unit makes a measured habit; a daily target hides it', async () => {
    openHabitForm({})
    const r = await render(<HabitFormHost />)
    await waitFor(() => !!document.querySelector('[data-habit-title]'), 'the form')
    await type(document.querySelector<HTMLInputElement>('[data-habit-title]')!, 'Read in bed')
    const sw = document.querySelector<HTMLElement>('[data-habit-measure] [role="switch"]')!
    await click(sw)
    await waitFor(() => !!document.querySelector('[data-habit-measure-unit]'), 'the unit')
    expect(document.querySelector('[data-habit-amount]')).toBeNull()
    await type(document.querySelector<HTMLInputElement>('[data-habit-measure-unit]')!, 'pages')
    await click(document.querySelector<HTMLElement>('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.toArray()).some((x) => x.title === 'Read in bed' && x.habit_measure && x.habit_unit === 'pages'), 'saved')
    await r.unmount()
  })
})
