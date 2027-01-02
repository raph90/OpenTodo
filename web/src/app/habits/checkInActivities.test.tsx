// @vitest-environment happy-dom
// Activities inside a habit check-in (OpenSpec change checkin-activities): logs tied to the
// check-in record, listed and added in its dialog, named in History, kept when the check-in
// is taken back with an offer to remove them, and kept through a move to another day.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createActivity, editActivityLog, logActivity } from '../../lib/activityActions'
import { logsOfCheckIn, removeCheckInActivities } from '../../lib/checkInActivities'
import { db } from '../../lib/db'
import { checkIn } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { undoBatch } from '../../lib/undo'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { bulkToast, hideBulkToast } from '../bulk/toastStore'
import { resetPanel } from '../panel'
import { ActivityPage } from './activities/ActivityPage'
import { useActivitiesModel } from './activities/useActivitiesModel'
import { CheckInActivities } from './CheckInActivities'
import { closeNote } from './checkInNoteStore'
import { dayNote, openDayNote } from './dayNoteStore'
import HabitsScreen from './HabitsScreen'
import { uncheckWithUndo } from './habitUndo'

const today = '2026-11-11'
const originalMedia = window.matchMedia
const q = (s: string) => document.querySelector<HTMLElement>(s)
const live = async (record: string) => logsOfCheckIn(await db.habitTallies.toArray(), record)

beforeEach(async () => {
  window.matchMedia = ((media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  closeNote()
  dayNote.set(null)
  hideBulkToast()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  resetPanel()
})

async function saladBar(): Promise<{ habit: string; record: string }> {
  const habit = await createTask({ title: 'Salad bar', due: { date: today }, recurrence: 'every day' })
  await updateTask(habit, { habit: true })
  await checkIn(habit, false, { today })
  return { habit, record: occurrenceId(habit, today) }
}

describe('activities inside a check-in', () => {
  it('a log tied to a check-in keeps the tie when it moves to another day', async () => {
    const { record } = await saladBar()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    const [row] = await live(record)
    expect(row.count).toBe(150)
    await editActivityLog(row, { date: '2026-11-10', amount: 150, note: '' }, today)
    const moved = await live(record)
    expect(moved.map((r) => r.date)).toEqual(['2026-11-10'])
  })

  it('removing a check-in\'s activities takes them all back with one Undo', async () => {
    const { record } = await saladBar()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    const protein = await createActivity({ title: 'Protein', unit: 'g', serving: 10 })
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    await logActivity(protein, { add: 35 }, { today, checkin: record })
    await logActivity(protein, { add: 5 }, { today })
    const removed = await removeCheckInActivities(record)
    expect(removed?.label).toBe('Removed 2 activities')
    expect(await live(record)).toEqual([])
    // The log of its own stays.
    expect((await db.habitTallies.toArray()).filter((r) => !r.deleted_at && r.series_id === protein).map((r) => r.count)).toEqual([5])
    await undoBatch(removed!.entry.id)
    expect((await live(record)).length).toBe(2)
  })

  it('A salad bar\'s parts: the check-in adds and lists them, and History names the habit', async () => {
    const { habit, record } = await saladBar()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await createActivity({ title: 'Protein', unit: 'g', serving: 10 })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!q('[data-habits-page]'))
    await act(async () => { openDayNote(habit, today) })
    await waitFor(() => !!q('[data-checkin-activities]'), 'the Activities section')
    await click(q('[data-checkin-add-activity]')!)
    const pick = q('[data-checkin-activity-pick]') as HTMLSelectElement
    await act(async () => {
      pick.value = fish
      pick.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect((q('[data-checkin-activity-amount]') as HTMLInputElement).value).toBe('100')
    await type(q('[data-checkin-activity-amount]') as HTMLInputElement, '150')
    await click(q('[data-checkin-activity-save]')!)
    await waitFor(() => !!q('[data-checkin-activity]'), 'the listed log')
    expect(q('[data-checkin-activities]')!.textContent).toContain('Fish')
    expect(q('[data-checkin-activities]')!.textContent).toContain('150 g')
    const [row] = await live(record)
    expect(row.series_id).toBe(fish)
    expect(row.date).toBe(today)
    await r.unmount()

    function Page() { return <ActivityPage id={fish} model={useActivitiesModel(today)} /> }
    const page = await render(<Page />)
    await waitFor(() => !!q('[data-entry-from-habit]'), 'the habit in History')
    expect(q('[data-entry-from-habit]')!.textContent).toContain('from Salad bar')
    await page.unmount()
  })

  it('Taking the check-in back keeps its activities and the toast offers to remove them', async () => {
    const { habit, record } = await saladBar()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    await uncheckWithUndo(habit)
    expect((await live(record)).length).toBe(1)
    const toast = bulkToast()!
    expect(toast.label).toBe('Check-in taken back')
    expect(toast.action?.label).toBe('Remove its activity')
    // History still names the habit once the check-in record is gone (PR 218 review).
    function Page() { return <ActivityPage id={fish} model={useActivitiesModel(today)} /> }
    const page = await render(<Page />)
    await waitFor(() => !!q('[data-entry-from-habit]'), 'the habit in History')
    expect(q('[data-entry-from-habit]')!.textContent).toContain('from Salad bar')
    await page.unmount()
    toast.action!.run()
    await waitFor(async () => (await live(record)).length === 0, 'removed')
  })

  it('a future day\'s check-in offers no Add activity (PR 218 review)', async () => {
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    const tasks = [(await db.tasks.get(fish))!]
    const record = { id: 'r1', series_id: 'salad' } as never
    const r = await render(<CheckInActivities record={record} date="2026-11-13" tasks={tasks} today={today} />)
    await waitFor(() => !!q('[data-checkin-activities]'), 'the section')
    expect(q('[data-checkin-add-activity]')).toBeNull()
    await r.unmount()
    const now = await render(<CheckInActivities record={record} date={today} tasks={tasks} today={today} />)
    await waitFor(() => !!q('[data-checkin-add-activity]'), 'today offers it')
    await now.unmount()
  })

  it('a zoned check-in keyed to tomorrow logs on the day it shows (PR 218 review)', async () => {
    const habit = await createTask({ title: 'Salad bar', due: { date: today }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await checkIn(habit, false, { today: '2026-11-12' })
    const record = occurrenceId(habit, '2026-11-12')
    const { DayNoteDialog } = await import('./DayNoteDialog')
    const r = await render(<DayNoteDialog seriesId={habit} date={today} occurrenceDate="2026-11-12" onClose={() => {}} />)
    await waitFor(() => !!q('[data-checkin-add-activity]'), 'Add activity on the shown day')
    await click(q('[data-checkin-add-activity]')!)
    const pick = q('[data-checkin-activity-pick]') as HTMLSelectElement
    await act(async () => { pick.value = fish; pick.dispatchEvent(new Event('change', { bubbles: true })) })
    await click(q('[data-checkin-activity-save]')!)
    await waitFor(async () => (await live(record)).length === 1, 'logged')
    expect((await live(record))[0].date).toBe(today)
    await r.unmount()
  })

  it('lowering an amount below its goal offers to remove the check-in\'s activities (PR 218 review)', async () => {
    const { changeAmount } = await import('../../lib/habitActions')
    const { stepAmount } = await import('./habitUndo')
    const { AmountDialog } = await import('./AmountDialog')
    const water = await createTask({ title: 'Water', due: { date: today }, recurrence: 'every day' })
    await updateTask(water, { habit: true, habit_amount: 2, habit_unit: 'glasses', habit_step: 1 })
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    const record = occurrenceId(water, today)
    await changeAmount(water, { exact: 2 }, { today })
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    await stepAmount(water, -1)
    await waitFor(() => bulkToast()?.action?.label === 'Remove its activity', 'Subtract offers removal')
    hideBulkToast()
    await changeAmount(water, { exact: 2 }, { today })
    const r = await render(<AmountDialog seriesId={water} date={today} onClose={() => {}} />)
    await waitFor(() => !!q('[data-habit-set-amount]'), 'the dialog')
    await type(q('[data-habit-set-amount]') as HTMLInputElement, '1')
    await click(q('[data-habit-amount-save]')!)
    await waitFor(() => bulkToast()?.action?.label === 'Remove its activity', 'Set amount offers removal')
    await r.unmount()
  })

  it('after "This and following" the toast names the piece\'s check-in, not the original\'s (PR 218 review)', async () => {
    const { checkInWithActivities } = await import('../../lib/checkInActivities')
    const root = await createTask({ title: 'Salad bar', due: { date: '2026-11-09' }, recurrence: 'every day' })
    await updateTask(root, { habit: true })
    const piece = await createTask({ title: 'Salad bar', due: { date: today }, recurrence: 'every day' })
    await updateTask(piece, { habit: true, split_from: { series: root, date: '2026-11-10' } })
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 100 }, { today, checkin: occurrenceId(root, today) })
    await logActivity(fish, { add: 150 }, { today, checkin: occurrenceId(piece, today) })
    expect((await checkInWithActivities(root, today))?.recordId).toBe(occurrenceId(piece, today))
  })

  it('a failed removal says so, and one Add makes one log however often it is pressed (PR 218 review)', async () => {
    const { habit, record } = await saladBar()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 150 }, { today, checkin: record })
    await uncheckWithUndo(habit)
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = vi.spyOn(db, 'transaction').mockRejectedValueOnce(new Error('QuotaExceededError'))
    bulkToast()!.action!.run()
    await waitFor(() => bulkToast()?.label !== 'Check-in taken back' && !bulkToast()?.action, 'the failure toast')
    expect(bulkToast()!.label).not.toBe('Removed 1 activity')
    expect(quiet).toHaveBeenCalled()
    broken.mockRestore()
    quiet.mockRestore()
    expect((await live(record)).length).toBe(1)
    // A double Add: one log.
    const { habit: h2, record: r2 } = await (async () => {
      const x = await createTask({ title: 'Lunch', due: { date: today }, recurrence: 'every day' })
      await updateTask(x, { habit: true })
      await checkIn(x, false, { today })
      return { habit: x, record: occurrenceId(x, today) }
    })()
    void h2
    const r = await render(<CheckInActivities record={(await db.tasks.get(r2))!} date={today} tasks={await db.tasks.toArray()} today={today} />)
    await waitFor(() => !!q('[data-checkin-add-activity]'), 'Add activity')
    await click(q('[data-checkin-add-activity]')!)
    const form = q('[data-checkin-add-form]') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    // The form closes once its one log is made; a second submission would have logged by then too.
    await waitFor(() => !q('[data-checkin-add-form]'), 'the form closes')
    expect((await live(r2)).length).toBe(1)
    await r.unmount()
  })

  it('History names a finite habit whose last check-in, the series itself, holds the log (PR 218 review)', async () => {
    const habit = await createTask({ title: 'Salad bar', due: { date: today }, recurrence: 'every day' })
    await updateTask(habit, { habit: true })
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 150 }, { today, checkin: habit })
    function Page() { return <ActivityPage id={fish} model={useActivitiesModel(today)} /> }
    const page = await render(<Page />)
    await waitFor(() => !!q('[data-entry-from-habit]'), 'the habit in History')
    expect(q('[data-entry-from-habit]')!.textContent).toContain('from Salad bar')
    await page.unmount()
  })

  it('a finite habit\'s last day lists its activities in the day\'s dialog (PR 218 review)', async () => {
    const habit = await createTask({ title: 'Salad bar', due: { date: today }, recurrence: 'every day until 2026-11-11' })
    await updateTask(habit, { habit: true })
    await checkIn(habit, false, { today })
    expect((await db.tasks.get(habit))!.completed_at).toBeTruthy()
    const fish = await createActivity({ title: 'Fish', unit: 'g', serving: 100 })
    await logActivity(fish, { add: 150 }, { today, checkin: habit })
    const { DayNoteDialog } = await import('./DayNoteDialog')
    const r = await render(<DayNoteDialog seriesId={habit} date={today} onClose={() => {}} />)
    await waitFor(() => !!q('[data-checkin-activity]'), 'the last day\'s activity')
    expect(q('[data-checkin-activities]')!.textContent).toContain('Fish')
    await r.unmount()
  })

  it('a check-in without activities keeps the plain Undo toast', async () => {
    const { habit } = await saladBar()
    await uncheckWithUndo(habit)
    expect(bulkToast()!.action).toBeUndefined()
  })
})
