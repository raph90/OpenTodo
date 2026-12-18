// @vitest-environment happy-dom
// Measured habits (OpenSpec change habit-measure, tasks 3.1, 4.1-4.3): the form's
// "Log a number at check-in", the number in the line after a check-in, Undo and take
// back, a past day's number in the day dialog, and the number in the month history.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createHabit, setDayValue, uncheckToday } from '../../lib/habitActions'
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
import { createMeasure } from '../../lib/measureActions'
import { habitReadingRequest } from '../../lib/habitReadingStore'
import { checkInInstanceWithUndo, checkInWithUndo } from './habitUndo'
import HabitReadingDialog from './HabitReadingDialog'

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

describe('linked measures', () => {
  it('saves and removes a link in the editor without changing the habit number setting', async () => {
    const habit = await reading()
    const props = { format: 'number', unit: 'km', places: 1, direction: 'up' }
    const measure = await createMeasure({ ...props, title: 'Distance', kind: 'read' })
    await createMeasure({ ...props, title: 'Open tasks', kind: 'automatic' })
    for (let i = 0; i < 50; i++) await createMeasure({ ...props, title: `Sample ${i}`, kind: 'read' })
    const picker = () => document.querySelector<HTMLButtonElement>('details [data-combobox] button')
    const open = async () => {
      openHabitForm({ taskId: habit })
      const r = await render(<HabitFormHost />)
      await waitFor(() => !!picker(), 'measure picker')
      return r
    }
    const preset = () => document.querySelector<HTMLInputElement>('[aria-label="Suggested value for Distance"]')
    const save = () => click(document.querySelector<HTMLElement>('[data-habit-save]')!)
    const first = await open()
    expect(document.querySelector('details')?.textContent).not.toContain('Sample 49')
    await click(picker()!)
    const search = () => document.querySelector<HTMLInputElement>('[role="combobox"][aria-label="Add measure"]')!
    const options = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)
    await type(search(), 'Open tasks')
    expect(options()).toEqual([])
    await type(search(), 'istan')
    expect(options()).toEqual(['Distance'])
    await key(search(), 'Enter')
    await type(preset()!, '2.5')
    await save()
    await waitFor(async () => (await db.effects.where('target_id').equals(measure).first())?.preset === 2.5, 'link saved')
    await waitFor(() => !document.querySelector('[data-habit-save]'), 'saved editor closed')
    await first.unmount()
    const second = await open()
    await waitFor(() => preset()?.value === '2.5', 'saved suggestion')
    await click(picker()!)
    await type(search(), 'Distance')
    expect(options()).toEqual([])
    await key(search(), 'Escape')
    await click(document.querySelector<HTMLElement>('[aria-label="Remove Distance"]')!)
    await save()
    await waitFor(async () => !!(await db.effects.where('target_id').equals(measure).first())?.deleted_at, 'link removed')
    expect((await db.tasks.get(habit))?.habit_measure).toBe(true)
    await second.unmount()
  })

  it('offers every instance, saves only selected readings and undoes them without undoing the habit', async () => {
    const newMeasure = (title: string, kind: string) => createMeasure({ title, kind, format: 'number', unit: '', places: 1, direction: 'up' })
    const distance = await newMeasure('Distance', 'counted')
    const level = await newMeasure('Level', 'read')
    const other = await newMeasure('Other', 'read')
    const habit = await createHabit({ title: 'Check equipment', rule: 'every day', tiny: '', anchor: '', part: null, times: ['09:00', '18:00'],
      measureLinks: [{ id: distance, preset: 3 }, { id: level, preset: null }, { id: other, preset: null }] })
    await checkInInstanceWithUndo(habit!.id, '09:00')
    const first = habitReadingRequest.get()!
    const dialog = await render(<HabitReadingDialog request={first} />)
    const field = (name: string) => document.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!
    expect(field('Distance').value).toBe('3')
    await type(field('Distance'), '4.5')
    const button = (label: string) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent === label)!
    await type(field('Level'), 'invalid')
    await click(button('Save'))
    expect(await db.goalMetricEntries.count()).toBe(0)
    expect(document.body.textContent).toContain('Enter a valid reading for Level')
    await type(field('Level'), '12')
    expect(document.body.textContent).not.toContain('Enter a valid reading for Level')
    await click(button('Save'))
    await waitFor(() => {
      const error = document.querySelector('[role="alert"]')
      if (error?.textContent) throw new Error(error.textContent)
      return habitReadingRequest.get() === null
    }, 'readings saved')
    const entries = (await db.goalMetricEntries.toArray()).filter((e) => !e.deleted_at)
    expect(entries.map((e) => [e.measure_id, e.value])).toEqual(expect.arrayContaining([[distance, 4.5], [level, 12]]))
    expect(entries).toHaveLength(2)
    await undoBatch(bulkToast()!.undoId!)
    expect((await db.goalMetricEntries.toArray()).filter((e) => !e.deleted_at)).toHaveLength(0)
    expect((await db.habitInstances.toArray()).some((i) => i.time === '09:00' && i.outcome === 'done')).toBe(true)
    await dialog.unmount()
    await checkInInstanceWithUndo(habit!.id, '18:00')
    const second = habitReadingRequest.get()!
    expect(second.submission).not.toBe(first.submission)
    const another = await render(<HabitReadingDialog request={second} />)
    await click(button('Skip'))
    expect(habitReadingRequest.get()).toBeNull()
    expect((await db.goalMetricEntries.toArray()).filter((e) => !e.deleted_at)).toHaveLength(0)
    await another.unmount()
  })

  it('offers readings for intermediate tallies before the day is kept', async () => {
    const id = await createMeasure({ title: 'Total', kind: 'counted', format: 'number', unit: '', places: 0, direction: 'up' })
    const habit = await createHabit({ title: 'Walk', rule: 'every day', part: null, tiny: '', anchor: '',
      amount: { goal: 3, step: 1, unit: 'laps' }, measureLinks: [{ id, preset: 1 }] })
    await checkInWithUndo(habit!.id, false)
    const first = habitReadingRequest.get()!
    await checkInWithUndo(habit!.id, false)
    expect(habitReadingRequest.get()?.submission).toBe(first.submission)
    const sheet = await render(<HabitReadingDialog request={first} />)
    await click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Skip')!)
    await sheet.unmount()
    expect(habitReadingRequest.get()?.fields[0].measure.id).toBe(id)
    expect(habitReadingRequest.get()?.submission).not.toBe(first.submission)
    expect(await db.goalMetricEntries.count()).toBe(0)
  })

  it('offers separate readings for weekly check-ins on different days', async () => {
    const id = await createMeasure({ title: 'Level', kind: 'read', format: 'number', unit: '', places: 1, direction: 'up' })
    const habit = await createHabit({ title: 'Practice', rule: 'every day', part: null, tiny: '', anchor: '',
      target: { count: 2, period: 'week' }, measureLinks: [{ id, preset: null }] })
    await checkInWithUndo(habit!.id, false)
    const first = habitReadingRequest.get()!
    expect(first.date).toBe('2026-11-11')
    const sheet = await render(<HabitReadingDialog request={first} />)
    await click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Skip')!)
    await sheet.unmount()
    vi.setSystemTime(new Date(2026, 10, 12, 12, 0))
    await checkInWithUndo(habit!.id, false)
    expect(habitReadingRequest.get()?.date).toBe('2026-11-12')
    expect((await db.tasks.get(habit!.id))?.habit_target).toBe(2)
    expect(await db.goalMetricEntries.count()).toBe(0)
  })
})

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
