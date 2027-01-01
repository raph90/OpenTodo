// @vitest-environment happy-dom
// Today as one day (fork: today-timeline): a habit with a time of its own is a row among the
// tasks at that time, with its check-in mark, and leaves the strip; a habit without a time or
// part stays a card. Checking in from the row records the day.
import { touchHabit } from '../lib/habitTouched'
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { occurrenceId } from '../lib/ids'
import { createProject, createTask, mutate, resetDeviceId, updateTask } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'
import { setPastDay, skipToday } from '../lib/habitActions'
import { DateTimePrefsProvider } from './DateTimePrefsProvider'
import { habitExtraReminderId, habitReminderId } from '../lib/habitReminders'
import { GroupBarContext } from '../ui'
import { bulkToast } from './bulk/toastStore'
import { undoBatch } from '../lib/undo'
import { TodayGlance } from '../phone/components/TodayGlance'
import type { CalendarEvent, Task } from '../lib/types'
import type { DayEntry } from '../lib/dayTimeline'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0)) // Wednesday 11 November 2026, 07:00
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

async function habit(title: string, due: { date: string; time?: string }): Promise<string> {
  const id = await createTask({ title, due, recurrence: 'every day' })
  await updateTask(id, { habit: true })
  return id
}

describe('timed habits in Today', () => {
  it('aligns the whole list when only the habit has a time and an estimate', async () => {
    const health = await createProject({ name: 'Health' })
    const walk = await habit('Walk', { date: '2026-11-11', time: '08:00' })
    await updateTask(walk, { project_id: health, estimate_minutes: 15 })
    const task = await createTask({ title: 'Book appointment', project_id: health, due: { date: '2026-11-11' } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const slots = (selector: string) => r.container.querySelector(`${selector} [data-row-props]`)?.getAttribute('data-slots-off')
    await waitFor(() => !!r.container.querySelector(`[data-entry-key="habit:${walk}"] [data-when-time]`), 'habit time')
    const off = slots(`[data-task-id="${task}"]`)
    expect(off).toBe(slots(`[data-entry-key="habit:${walk}"]`))
    expect(off?.split(' ')).not.toContain('date')
    expect(off?.split(' ')).not.toContain('estimate')
    await r.unmount()
  })

  it('uses the chosen week start when a Sunday check-in meets a weekly target', async () => {
    const id = await habit('Walk', { date: '2026-11-11', time: '09:00' })
    await updateTask(id, { habit_target: 1, habit_period: 'week' })
    await setPastDay(id, '2026-11-08', 'done')
    await mutate('user_prefs', 'me', { week_start: 'mon' })
    navigate({ view: 'today' })
    const r = await render(<DateTimePrefsProvider><TaskListView route={{ view: 'today' }} /></DateTimePrefsProvider>)
    const entry = () => document.querySelector(`[data-entry-key="habit:${id}"]`)
    const card = () => document.querySelector(`[data-strip-chip="${id}"]`)
    try {
      await waitFor(() => !!entry() && !!card())
      await act(async () => { await mutate('user_prefs', 'me', { week_start: 'sun' }) })
      await waitFor(() => !card(), 'weekly target met in the strip')
      expect(entry()).toBeNull()
    } finally { await r.unmount() }
  })

  it('a habit at 09:00 is a row between the 08:00 and 10:00 tasks, out of the strip, and its mark checks in', async () => {
    const early = await createTask({ title: 'Early call', due: { date: '2026-11-11', time: '08:00' } })
    const late = await createTask({ title: 'Late review', due: { date: '2026-11-11', time: '10:00' } })
    const stretch = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    const read = await habit('Read', { date: '2026-11-11' })
    const health = await createProject({ name: 'Health', color: '#16a34a' })
    await updateTask(stretch, { project_id: health, estimate_minutes: 10 })
    await updateTask(late, { project_id: health, estimate_minutes: 30 })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const entry = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${stretch}"]`)
    await waitFor(() => !!entry() && !!document.querySelector(`[data-task-id="${late}"]`), 'the habit row')
    // In time order among the tasks.
    const order = [...document.querySelectorAll<HTMLElement>(`[data-task-id="${early}"], [data-entry-key="habit:${stretch}"], [data-task-id="${late}"]`)]
      .map((el) => el.dataset.taskId ?? el.dataset.entryKey)
    expect(order).toEqual([early, `habit:${stretch}`, late])
    expect(entry()!.textContent).toContain('09:00')
    // A task row's chrome (fork: habit-row-chrome): the divider after a row, then its project and estimate; the next task draws its divider too.
    expect(entry()!.hasAttribute('data-task-group-separator')).toBe(true)
    expect(document.querySelector(`[data-task-group-separator][data-task-id="${late}"], [data-task-group-separator] [data-task-id="${late}"]`)).not.toBeNull()
    expect(entry()!.querySelector('[data-row-cell="project"]')!.textContent).toBe('Health')
    expect(entry()!.querySelector('[data-estimate]')!.textContent).toContain('10m')
    // In the list's columns, as a task's (fork: habit-row-column): the open control is the row grid,
    // the cells sit in its property column with the list's slot widths, and the row keeps the trailing slot.
    const task = document.querySelector<HTMLElement>(`[data-task-id="${late}"]`)!
    expect(entry()!.querySelector('[data-row-open] [data-row-props] [data-row-cell="project"]')).not.toBeNull()
    expect(entry()!.querySelector('[data-row-props]')!.getAttribute('data-slots-off')).toBe(task.querySelector('[data-row-props]')!.getAttribute('data-slots-off'))
    expect(!!entry()!.querySelector('[data-row-trailing]')).toBe(!!task.querySelector('[data-row-trailing]'))
    // A card at the top too, beside its row (fork: today-habit-cards); the untimed habit is a card.
    expect(document.querySelector(`[data-strip-chip="${stretch}"]`)).not.toBeNull()
    expect(document.querySelector(`[data-strip-chip="${stretch}"][data-kept-card]`)).toBeNull()
    expect(document.querySelector(`[data-strip-chip="${read}"]`)).not.toBeNull()
    await click(entry()!.querySelector<HTMLElement>('[data-entry-check]')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(stretch, '2026-11-11')))?.completed_at, 'checked in')
    // Kept, it goes back to the strip as a filled card (fork: kept-habit-card).
    await waitFor(() => !entry() && !!document.querySelector(`[data-strip-chip="${stretch}"][data-kept-card]`), 'back in the strip, kept')
    await r.unmount()
  })
})

describe('habit rows on a phone and skipped habits (fork: habit-phone-row, habit-skip-card)', () => {
  it('on the phone screens a habit row is a phone row: in the card, its mark in the check column, its time and project on the facts line', async () => {
    const late = await createTask({ title: 'Late review', due: { date: '2026-11-11', time: '10:00' } })
    const stretch = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    const health = await createProject({ name: 'Health', color: '#16a34a' })
    await updateTask(stretch, { project_id: health })
    navigate({ view: 'today' })
    const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
    const entry = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${stretch}"]`)
    await waitFor(() => !!entry() && !!document.querySelector(`[data-task-id="${late}"]`), 'the habit row')
    const row = entry()!
    // In the list's card, with its hairline (the phone row's [data-phone-row] + [data-phone-row] rule), never a task row.
    expect(row.hasAttribute('data-phone-row')).toBe(true)
    expect(row.hasAttribute('data-task-id')).toBe(false)
    expect(row.className).toContain('bg-surface')
    expect(row.querySelector('[data-entry-check] [data-ring]')).not.toBeNull()
    // No desktop anatomy: no lead slot, time column or property column.
    expect(row.querySelector('[data-leading-slot], [data-row-time], [data-row-props]')).toBeNull()
    expect([...row.querySelectorAll('[data-fact]')].map((f) => f.textContent)).toEqual(['09:00', 'Health'])
    await r.unmount()
  })

  it('a timed habit skipped today is no row; its card in the strip shows the skip, and is gone next time (fork: habits-done-today)', async () => {
    const stretch = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await createTask({ title: 'Late review', due: { date: '2026-11-11', time: '10:00' } })
    navigate({ view: 'today' })
    let r = await render(<TaskListView route={{ view: 'today' }} />)
    const card = () => document.querySelector<HTMLElement>(`[data-strip-chip="${stretch}"]`)
    await waitFor(() => !!card(), 'the card')
    touchHabit(stretch)
    await skipToday(stretch, { today: '2026-11-11' })
    await waitFor(() => !!card()?.hasAttribute('data-skipped-card'), 'the skipped card')
    expect(document.querySelector(`[data-entry-key="habit:${stretch}"]`)).toBeNull()
    expect(card()!.hasAttribute('data-skipped-card')).toBe(true)
    expect(card()!.querySelector('[data-ring="skipped"]')).not.toBeNull()
    // Its mark is no check-in: a skip is taken back with Undo or on the habit's page.
    expect(card()!.querySelector('[data-strip-check]')).toBeNull()
    await r.unmount()
    r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => document.body.textContent?.includes('Late review') ?? false, 'Today again')
    expect(card()).toBeNull()
    await r.unmount()
  })
})

describe('Up next', () => {
  it('on desktop names the habit at 09:00 before an untimed task, and opens the habit', async () => {
    await createTask({ title: 'Tidy the desk', due: { date: '2026-11-11' } })
    const stretch = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => document.querySelector('[data-up-next]')?.getAttribute('data-up-next') === 'habit', 'Up next')
    // Beside the date line in the header, not a row of its own (header-diet).
    expect(document.querySelector('[data-page-header] [data-up-next]')!.textContent).toBe('·Up next09:00Stretch')
    await click(document.querySelector<HTMLElement>('[data-up-next-open]')!)
    expect(location.pathname).toBe(`/habits/${stretch}`)
    await r.unmount()
  })

  it("on the phone's glance names an event even beside a single open task", async () => {
    const task = { id: 't1', title: 'Tidy the desk', due: { date: '2026-11-11' }, completed_at: null } as unknown as Task
    const event = { id: 'e1', subscriptionId: 'work', uid: 'e1', summary: 'Standup', location: '', allDay: false, free: false, start: { date: '2026-11-11', time: '09:30' }, end: { date: '2026-11-11', time: '09:45' } } as CalendarEvent
    const entries: DayEntry[] = [{ kind: 'event', key: 'event:e1', time: '09:30', end: '09:45', block: { id: 'e1', start: 570, end: 585, event } }]
    const r = await render(<TodayGlance listed={[task]} done={0} late={0} today="2026-11-11" onLate={() => {}} entries={entries} at={new Date(2026, 10, 11, 7, 0).getTime()} />)
    await waitFor(() => !!document.querySelector('[data-glance="next"]'), 'the card')
    expect(document.querySelector('[data-glance="next"]')!.getAttribute('data-up-next')).toBe('event')
    expect(document.querySelector('[data-glance="next"]')!.textContent).toContain('Standup')
    await r.unmount()
  })
})

/** Reminders as the habit form writes them: one at the due time, more as later offsets. */
async function remind(taskId: string, offsets: number[]) {
  const base = { task_id: taskId, kind: 'relative', fire_at: null, delivered_at: null, dismissed_at: null, created_at: 1, deleted_at: null }
  await db.reminders.put({ ...base, id: habitReminderId(taskId), offset_minutes: 0 } as never)
  for (const [i, off] of offsets.entries()) await db.reminders.put({ ...base, id: habitExtraReminderId(taskId, i + 1), offset_minutes: off } as never)
}

describe('a habit with several reminder times (fork: habit-reminder-instances)', () => {
  it('an amount habit is a row at each time; checking one in adds a step and leaves the later ones', async () => {
    const water = await createTask({ title: 'Drink water', due: { date: '2026-11-11', time: '10:50' }, recurrence: 'every day' })
    await updateTask(water, { habit: true, habit_amount: 3, habit_step: 1 })
    await remind(water, [190, 430])
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const rows = () => [...document.querySelectorAll<HTMLElement>(`[data-entry-key^="habit:${water}@"]`)].map((e) => e.dataset.entryKey)
    await waitFor(() => rows().length === 3, 'three rows')
    expect(rows()).toEqual([`habit:${water}@10:50`, `habit:${water}@14:00`, `habit:${water}@18:00`])
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${water}@10:50"] [data-entry-check]`)!)
    await waitFor(() => rows().length === 2, 'the first done')
    expect(rows()).toEqual([`habit:${water}@14:00`, `habit:${water}@18:00`])
    await r.unmount()
  })

  // Every habit of the day keeps its card (fork: today-habit-cards): an amount habit's card follows its rows.
  it('an amount habit with four times has its card; two check-ins leave half its share and two rows; the card checks one in', async () => {
    const water = await createTask({ title: 'Drink water', due: { date: '2026-11-11', time: '08:00' }, recurrence: 'every day' })
    await updateTask(water, { habit: true, habit_amount: 4, habit_step: 1 })
    await remind(water, [240, 480, 720])
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const rows = () => [...document.querySelectorAll<HTMLElement>(`[data-entry-key^="habit:${water}@"]`)].map((e) => e.dataset.entryKey)
    const card = () => document.querySelector<HTMLElement>(`[data-strip-chip="${water}"]`)
    await waitFor(() => rows().length === 4 && !!card(), 'four rows and the card')
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${water}@08:00"] [data-entry-check]`)!)
    await waitFor(() => rows().length === 3, 'one done')
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${water}@12:00"] [data-entry-check]`)!)
    await waitFor(() => rows().length === 2, 'two done')
    expect(rows()).toEqual([`habit:${water}@16:00`, `habit:${water}@20:00`])
    // DayMark draws an amount's share as the --share angle of its conic fill: half is 180deg.
    await waitFor(() => card()!.querySelector<HTMLElement>('[data-ring="partial"]')?.style.getPropertyValue('--share') === '180deg', 'half its share')
    await click(card()!.querySelector<HTMLElement>('[data-strip-check]')!)
    await waitFor(() => rows().length === 1, 'the card checked one in')
    expect(rows()).toEqual([`habit:${water}@20:00`])
    await r.unmount()
  })

  // A habit without habit_times keeps the old meaning: its reminder times are rows, one check-in keeps the whole day (fork: habit-reminder-instances; habit-times D8).
  it('a plain habit with reminder times only: one check-in clears every row and keeps the day', async () => {
    const meds = await createTask({ title: 'Take medication', due: { date: '2026-11-11', time: '08:00' }, recurrence: 'every day' })
    await updateTask(meds, { habit: true })
    await remind(meds, [720])
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const rows = () => document.querySelectorAll(`[data-entry-key^="habit:${meds}@"]`).length
    await waitFor(() => rows() === 2 && !!document.querySelector(`[data-strip-chip="${meds}"]`), 'two rows and the card')
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${meds}@08:00"] [data-entry-check]`)!)
    await waitFor(() => rows() === 0 && !!document.querySelector(`[data-strip-chip="${meds}"][data-kept-card]`), 'every row gone, the card kept')
    await r.unmount()
  })

  // A habit with habit_times is made of instances (habit-times D3, D6): each row checks in its own; the last keeps the day.
  it('a habit with habit_times is a row at each time; checking one in leaves the other, and the last keeps the day', async () => {
    const meds = await createTask({ title: 'Take medication', due: { date: '2026-11-11', time: '08:00' }, recurrence: 'every day' })
    await updateTask(meds, { habit: true, habit_times: ['08:00', '20:00'] })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const rows = () => document.querySelectorAll(`[data-entry-key^="habit:${meds}@"]`).length
    await waitFor(() => rows() === 2 && !!document.querySelector(`[data-strip-chip="${meds}"]`), 'two rows and the card')
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${meds}@08:00"] [data-entry-check]`)!)
    await waitFor(() => rows() === 1 && !!document.querySelector(`[data-entry-key="habit:${meds}@20:00"]`), 'the other row left')
    expect(document.querySelector(`[data-strip-chip="${meds}"][data-kept-card]`)).toBeNull()
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${meds}@20:00"] [data-entry-check]`)!)
    await waitFor(() => rows() === 0 && !!document.querySelector(`[data-strip-chip="${meds}"][data-kept-card]`), 'every row gone, the card kept')
    await r.unmount()
  })
})

describe('a plain habit with several times (habit-times D6)', () => {
  const rowKeys = (h: string) => [...document.querySelectorAll<HTMLElement>(`[data-entry-key^="habit:${h}@"]`)].map((e) => e.dataset.entryKey)

  it('a habit with three times lists a row per pending instance and its card shows the share (habit-times D6)', async () => {
    const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await updateTask(h, { habit_times: ['09:00', '13:00', '18:00'] })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const rows = () => rowKeys(h)
    await waitFor(() => rows().length === 3, 'three rows')
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@09:00"] [data-entry-check]`)!)
    await waitFor(() => rows().length === 2, 'two left')
    const card = () => document.querySelector<HTMLElement>(`[data-strip-chip="${h}"]`)!
    await waitFor(() => card().querySelector('[data-strip-measure]')?.textContent === '1/3', 'the share in words')
    // A third filled: DayMark draws a share as a conic fill.
    expect(card().querySelector<HTMLElement>('[data-ring="partial"]')!.style.getPropertyValue('--share')).toBe('120deg')
    expect(card().hasAttribute('data-kept-card')).toBe(false)
    // The card checks in the next pending instance (13:00).
    await click(card().querySelector<HTMLElement>('[data-strip-check]')!)
    await waitFor(() => rows().join() === `habit:${h}@18:00`, 'one left')
    // The last one keeps the day: no row, the card kept.
    await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@18:00"] [data-entry-check]`)!)
    await waitFor(() => rows().length === 0 && !!document.querySelector(`[data-strip-chip="${h}"][data-kept-card]`), 'kept')
    await r.unmount()
  })

  it('a moved instance stands at its new time in the list', async () => {
    const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await updateTask(h, { habit_times: ['09:00', '13:00'] })
    const { moveInstance } = await import('../lib/habitInstanceActions')
    await moveInstance(h, '09:00', '15:00', { today: '2026-11-11' })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!document.querySelector(`[data-entry-key="habit:${h}@09:00"]`), 'the row')
    expect(rowKeys(h)).toEqual([`habit:${h}@13:00`, `habit:${h}@09:00`])
    expect(document.querySelector(`[data-entry-key="habit:${h}@09:00"]`)!.textContent).toContain('15:00')
    await r.unmount()
  })

  it('on the phone screens each pending instance is a phone row at its time', async () => {
    const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await updateTask(h, { habit_times: ['09:00', '13:00'] })
    navigate({ view: 'today' })
    const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
    await waitFor(() => rowKeys(h).length === 2, 'two rows')
    const row = document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@13:00"]`)!
    expect(row.hasAttribute('data-phone-row')).toBe(true)
    expect(row.querySelector('[data-fact="time"]')!.textContent).toBe('13:00')
    await r.unmount()
  })

  // Ruling R10: taking back a kept habit made of instances reopens its last instance, with the day record, in one Undo.
  it('the kept card takes back the last instance with the day; Undo keeps the day again', async () => {
    const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await updateTask(h, { habit_times: ['09:00', '13:00', '18:00'] })
    navigate({ view: 'today' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const card = () => document.querySelector<HTMLElement>(`[data-strip-chip="${h}"]`)
    await waitFor(() => rowKeys(h).length === 3, 'three rows')
    for (const at of ['09:00', '13:00', '18:00']) {
      vi.setSystemTime(new Date(2026, 10, 11, Number(at.slice(0, 2)), 5))
      await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@${at}"] [data-entry-check]`)!)
      await waitFor(() => !document.querySelector(`[data-entry-key="habit:${h}@${at}"]`), `${at} done`)
    }
    const record = () => db.tasks.get(occurrenceId(h, '2026-11-11'))
    await waitFor(() => !!card()?.hasAttribute('data-kept-card'), 'kept')
    await click(card()!.querySelector<HTMLElement>('[data-strip-check]')!)
    await waitFor(() => rowKeys(h).join() === `habit:${h}@18:00` && card()!.querySelector('[data-strip-measure]')?.textContent === '2/3', 'the last one back, 2/3')
    expect(card()!.hasAttribute('data-kept-card')).toBe(false)
    const rec = await record()
    expect(!rec || !!rec.deleted_at).toBe(true)
    // The rows change when the batch is written; its Undo entry and offer come a few awaits later
    // (applyBatch, then uncheckWithUndo). Undo the take-back's own offer, not the 18:00 check-in's.
    await waitFor(() => bulkToast()?.label === 'Check-in taken back', 'the take-back offer')
    const undone = await undoBatch(bulkToast()!.undoId!)
    expect(undone).toMatchObject({ label: 'Check-in taken back', skipped: [] })
    await waitFor(() => rowKeys(h).length === 0 && !!card()?.hasAttribute('data-kept-card'), 'kept again')
    expect((await record())?.deleted_at ?? null).toBeNull()
    await r.unmount()
  })

  it("the check-in menu's instance option acts on the next instance", async () => {
    const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
    await updateTask(h, { habit_times: ['09:00', '13:00'], habit_tiny: 'one stretch' })
    const { checkInItems } = await import('./habits/HabitRow')
    const series = (await db.tasks.get(h))!
    const items = checkInItems(series, 'due', '2026-11-11', { instances: true })
    expect(items.map((i) => i.kind === 'action' && i.id)).toEqual(['done', 'tiny', 'skip'])
    expect(items.map((i) => i.kind === 'action' && i.label)).toEqual(['Check in next', 'Log the tiny version (next): one stretch', 'Skip next'])
    // As the plain branch: no Skip for a habit due later; a target habit offers it too (habit-skip-fixes).
    expect(checkInItems(series, 'later', '2026-11-11', { instances: true }).map((i) => i.kind === 'action' && i.id)).toEqual(['done', 'tiny'])
    const target = { ...series, habit_target: 3, habit_period: 'week' } as typeof series
    expect(checkInItems(target, 'due', '2026-11-11', { instances: true }).map((i) => i.kind === 'action' && i.id)).toEqual(['done', 'tiny', 'skip'])
    const skip = items.find((i) => i.kind === 'action' && i.id === 'skip')!
    if (skip.kind === 'action') await skip.onSelect()
    await waitFor(async () => (await db.habitInstances.toArray()).some((x) => x.series_id === h && x.time === '09:00' && x.outcome === 'skipped'), 'the first skipped')
  })
})
