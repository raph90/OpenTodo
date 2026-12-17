// @vitest-environment happy-dom
// A habit day's instances written one by one (OpenSpec change habit-times D3, D4): one batch and one Undo each.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { checkIn, makeHabit, setPastDay, skipToday } from '../../lib/habitActions'
import { habitExtraReminderId, habitReminderId } from '../../lib/habitReminders'
import { applyReminderAction } from '../../lib/shellActions'
import { checkInFromReminder, checkInInstance, moveInstance, skipInstance } from '../../lib/habitInstanceActions'
import { instanceId } from '../../lib/habitInstances'
import { instanceReminderId, planTimesReminders } from '../../lib/habitTimes'
import { mutateMany } from '../../lib/ops'
import { undoBatch } from '../../lib/undo'
import { click, flush, render, waitFor } from '../../ui/test-utils'
import { GroupBarContext } from '../../ui'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { TaskListView } from '../TaskListView'
import { HabitPage } from './HabitPage'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0))
  await db.delete(); await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const T = '2026-11-11'
async function threeTimes(): Promise<string> {
  const id = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_times: ['09:00', '13:00', '18:00'] })
  return id
}

it('each check-in writes its instance; the last writes the day record; Undo takes both back (RF3)', async () => {
  const h = await threeTimes()
  await checkInInstance(h, null, false, { today: T })
  expect((await db.habitInstances.get(instanceId(h, T, '09:00')))!.outcome).toBe('done')
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
  await checkInInstance(h, '13:00', true, { today: T })
  const last = await checkInInstance(h, null, false, { today: T })
  const day = await db.tasks.get(occurrenceId(h, T))
  expect(day?.completed_at).toBeTruthy()
  expect(day?.tiny).toBe(true)
  expect(last?.entry).toBeTruthy()
  await undoBatch(last!.entry!.id)
  const evening = await db.habitInstances.get(instanceId(h, T, '18:00'))
  expect(evening?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(occurrenceId(h, T)))?.completed_at ?? null).toBeNull()
  expect((await db.tasks.get(h))!.due!.date).toBe(T)
})

it('a skipped instance means no day record however the rest go', async () => {
  const h = await threeTimes()
  await skipInstance(h, '13:00', { today: T })
  await checkInInstance(h, '09:00', false, { today: T })
  await checkInInstance(h, '18:00', false, { today: T })
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
})

it('a move keeps the set time as the key and the day as the day', async () => {
  const h = await threeTimes()
  await moveInstance(h, '13:00', '16:30', { today: T })
  const r = await db.habitInstances.get(instanceId(h, T, '13:00'))
  expect([r!.outcome, r!.moved_to, r!.date]).toEqual(['open', '16:30', T])
  await moveInstance(h, '13:00', '13:00', { today: T })
  expect((await db.habitInstances.get(instanceId(h, T, '13:00')))!.moved_to).toBeNull()
})

it('an amount habit writes no instance records', async () => {
  const id = await createTask({ title: 'Water', due: { date: T, time: '10:50' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1, habit_times: ['10:50', '14:00', '18:00'] })
  expect(await checkInInstance(id, null, false, { today: T })).not.toBeNull()
  expect(await db.habitInstances.count()).toBe(0)
})

it('Done on a past day fills every instance; Clear removes them', async () => {
  const h = await threeTimes()
  const { setPastDay } = await import('../../lib/habitActions')
  await setPastDay(h, '2026-11-10', 'done', Date.now(), T)
  const day = await db.habitInstances.where('date').equals('2026-11-10').toArray()
  expect(day.map((r) => r.outcome).sort()).toEqual(['done', 'done', 'done'])
  await setPastDay(h, '2026-11-10', 'clear', Date.now(), T)
  expect((await db.habitInstances.where('date').equals('2026-11-10').toArray()).every((r) => r.deleted_at)).toBe(true)
})

it('a day kept as a whole never checks in again from its instances (the series stays on tomorrow)', async () => {
  const h = await threeTimes()
  await checkIn(h, false, { today: T })
  expect((await db.tasks.get(h))!.due!.date).toBe('2026-11-12')
  for (const time of ['09:00', '13:00', '18:00']) await checkInInstance(h, time, false, { today: T })
  expect((await db.tasks.get(h))!.due!.date).toBe('2026-11-12')
  expect(await db.tasks.get(occurrenceId(h, '2026-11-12'))).toBeUndefined()
  expect((await db.habitInstances.get(instanceId(h, T, '18:00')))!.outcome).toBe('done')
})

it('whole-day Done sets every instance done, Tiny every instance tiny', async () => {
  const h = await threeTimes()
  const D = '2026-11-10'
  await setPastDay(h, D, 'tiny', Date.now(), T)
  await setPastDay(h, D, 'done', Date.now(), T)
  expect((await db.habitInstances.where('date').equals(D).toArray()).map((r) => r.outcome)).toEqual(['done', 'done', 'done'])
  await setPastDay(h, D, 'tiny', Date.now(), T)
  expect((await db.habitInstances.where('date').equals(D).toArray()).map((r) => r.outcome)).toEqual(['tiny', 'tiny', 'tiny'])
})

it('Clear removes every live instance record of the day, orphans included', async () => {
  const h = await threeTimes()
  const D = '2026-11-10'
  await setPastDay(h, D, 'done', Date.now(), T)
  await db.habitInstances.put({ id: 'orphan', series_id: h, date: D, time: '07:00', moved_to: null, outcome: 'done', completed_at: 1, created_at: 1, deleted_at: null, _clock: {} })
  await setPastDay(h, D, 'clear', Date.now(), T)
  const left = await db.habitInstances.where('date').equals(D).toArray()
  expect(left).toHaveLength(4)
  expect(left.every((r) => r.deleted_at)).toBe(true)
})

it('a target habit standing past an unkept today: its last instance still writes today\'s record', async () => {
  const id = await createTask({ title: 'Gym', due: { date: '2026-11-13', time: '09:00' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_target: 3, habit_period: 'week', habit_times: ['09:00', '13:00', '18:00'] })
  for (const time of ['09:00', '13:00', '18:00']) await checkInInstance(id, time, false, { today: T })
  expect((await db.tasks.get(occurrenceId(id, T)))?.completed_at).toBeTruthy()
})

it('the last reminder check-in of an extra day records that day and keeps Friday scheduled', async () => {
  const thursday = '2026-11-12', friday = '2026-11-13'
  const id = await createTask({ title: 'Run', due: { date: friday, time: '09:00' }, recurrence: 'every mon, fri' })
  await updateTask(id, { habit: true, habit_times: ['09:00', '13:00'] })
  await checkInInstance(id, '09:00', false, { today: thursday })
  const result = await checkInFromReminder(id, habitExtraReminderId(id, 1), { today: thursday })
  expect((await db.tasks.get(occurrenceId(id, thursday)))?.completed_at).toBeTruthy()
  expect(await db.tasks.get(occurrenceId(id, friday))).toBeUndefined()
  expect((await db.tasks.get(id))?.due).toEqual({ date: friday, time: '09:00' })
  await undoBatch(result!.entry!.id)
  expect((await db.tasks.get(occurrenceId(id, thursday)))?.deleted_at).toBeTruthy()
  expect((await db.tasks.get(id))?.due?.date).toBe(friday)
})

it('a moved instance gets a one-off reminder; checking it in takes it back (habit-times D5)', async () => {
  const h = await threeTimes()
  const series = (await db.tasks.get(h))!
  await mutateMany(planTimesReminders(h, series.due!, ['09:00', '13:00', '18:00'], 10, [], 1))
  const rid = instanceReminderId(instanceId(h, T, '13:00'))
  await moveInstance(h, '13:00', '16:30', { today: T })
  const r = await db.reminders.get(rid)
  expect(r?.kind).toBe('absolute')
  expect(r?.deleted_at ?? null).toBeNull()
  expect(r?.fire_at).toBe(new Date(2026, 10, 11, 16, 20).getTime())
  await checkInInstance(h, '13:00', false, { today: T })
  expect((await db.reminders.get(rid))?.deleted_at).toBeTruthy()
})

it('moving back takes the one-off reminder back; no reminders set, no one-off', async () => {
  const h = await threeTimes()
  await moveInstance(h, '13:00', '16:30', { today: T })
  expect(await db.reminders.get(instanceReminderId(instanceId(h, T, '13:00')))).toBeUndefined()
  const series = (await db.tasks.get(h))!
  await mutateMany(planTimesReminders(h, series.due!, ['09:00', '13:00', '18:00'], 0, [], 1))
  await moveInstance(h, '18:00', '19:00', { today: T })
  const rid = instanceReminderId(instanceId(h, T, '18:00'))
  expect((await db.reminders.get(rid))?.deleted_at ?? null).toBeNull()
  await moveInstance(h, '18:00', '18:00', { today: T })
  expect((await db.reminders.get(rid))?.deleted_at).toBeTruthy()
})

it('a habit without habit_times is no instance habit: checkInInstance is a plain check-in and writes no records (D8)', async () => {
  const h = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day' })
  await updateTask(h, { habit: true })
  await mutateMany(planTimesReminders(h, { date: T, time: '09:00' }, ['09:00', '13:00'], 0, [], Date.now()))
  await checkInInstance(h, '13:00', false, { today: T })
  expect(await db.habitInstances.toArray()).toEqual([])
  expect((await db.tasks.get(occurrenceId(h, T)))?.completed_at).toBeTruthy()
})

// Phone rows (habit-times D4): in the narrow list an instance is a phone row keyed habit:<id>@<time>.
it('on the phone Today draws each instance as a phone row keyed by its time', async () => {
  const h = await threeTimes()
  resetPanel()
  navigate({ view: 'today' })
  const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
  const row = (t: string) => document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@${t}"]`)
  await waitFor(() => !!row('09:00') && !!row('13:00') && !!row('18:00'), 'the three instance rows')
  for (const t of ['09:00', '13:00', '18:00']) expect(row(t)!.hasAttribute('data-phone-row')).toBe(true)
  await r.unmount()
})

// I1: the notification's Done and the habit page act on instances, never the whole day at once (D3, D8).
async function reminding(): Promise<string> {
  const h = await threeTimes()
  const series = (await db.tasks.get(h))!
  await mutateMany(planTimesReminders(h, series.due!, ['09:00', '13:00', '18:00'], 0, [], 1))
  return h
}
const at = (h: number, m: number) => new Date(2026, 10, 11, h, m).getTime()

it('Done on a time\'s reminder notification checks in that time\'s instance only', async () => {
  const h = await reminding()
  expect(await applyReminderAction(habitExtraReminderId(h, 1), 'done', at(13, 1))).toBe(true)
  expect((await db.habitInstances.get(instanceId(h, T, '13:00')))?.outcome).toBe('done')
  expect(await db.habitInstances.get(instanceId(h, T, '09:00'))).toBeUndefined()
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
  expect((await db.tasks.get(h))!.due!.date).toBe(T)
  await applyReminderAction(habitReminderId(h), 'done', at(13, 2))
  expect((await db.habitInstances.get(instanceId(h, T, '09:00')))?.outcome).toBe('done')
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
})

it('Done on yesterday\'s notification after midnight leaves today\'s instances alone (#42 C20)', async () => {
  const h = await reminding()
  const T2 = '2026-11-12'
  vi.setSystemTime(new Date(2026, 10, 12, 8, 0))
  expect(await applyReminderAction(habitExtraReminderId(h, 1), 'done', Date.now(), at(13, 0))).toBe(true)
  expect(await db.habitInstances.get(instanceId(h, T2, '13:00'))).toBeUndefined()
  expect(await db.habitInstances.get(instanceId(h, T2, '09:00'))).toBeUndefined()
})

it('Done on a moved instance\'s one-off reminder checks in that instance; Done on an instance already done writes nothing', async () => {
  const h = await reminding()
  await moveInstance(h, '18:00', '19:00', { today: T })
  const rid = instanceReminderId(instanceId(h, T, '18:00'))
  await applyReminderAction(rid, 'done', at(19, 1))
  expect((await db.habitInstances.get(instanceId(h, T, '18:00')))?.outcome).toBe('done')
  expect(await db.habitInstances.get(instanceId(h, T, '09:00'))).toBeUndefined()
  await applyReminderAction(habitExtraReminderId(h, 2), 'done', at(19, 2))
  expect(await db.habitInstances.get(instanceId(h, T, '13:00'))).toBeUndefined()
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
})

it('the habit page\'s Check in and Tiny version act on the next instance', async () => {
  const h = await threeTimes()
  const r = await render(<HabitPage id={h} />)
  await waitFor(() => !!document.querySelector('[data-habit-log] [data-check-in]'), 'the log row')
  await click(document.querySelector<HTMLElement>('[data-habit-log] [data-check-in]')!)
  await waitFor(async () => (await db.habitInstances.get(instanceId(h, T, '09:00')))?.outcome === 'done', '09:00 done')
  await click(document.querySelector<HTMLElement>('[data-habit-log] [data-log-tiny]')!)
  await waitFor(async () => (await db.habitInstances.get(instanceId(h, T, '13:00')))?.outcome === 'tiny', '13:00 tiny')
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
  expect((await db.tasks.get(h))!.due!.date).toBe(T)
  await r.unmount()
})

// I2: a whole-day choice takes back a moved instance's one-off reminder, in its batch (D5).
it('Skip this day, Done, Tiny and Clear take back a moved instance\'s one-off reminder; Undo restores it', async () => {
  for (const choice of ['skip', 'done', 'tiny', 'clear'] as const) {
    await db.delete(); await db.open(); await db.meta.put({ key: 'userId', value: 'u1' }); resetDeviceId()
    const h = await reminding()
    if (choice === 'clear') await checkInInstance(h, '09:00', false, { today: T })
    await moveInstance(h, '18:00', '19:00', { today: T })
    const rid = instanceReminderId(instanceId(h, T, '18:00'))
    expect((await db.reminders.get(rid))?.deleted_at ?? null).toBeNull()
    const r = choice === 'skip' ? await skipToday(h, { today: T }) : await setPastDay(h, T, choice, Date.now(), T)
    expect((await db.reminders.get(rid))?.deleted_at, choice).toBeTruthy()
    await undoBatch(r!.entry!.id)
    expect((await db.reminders.get(rid))?.deleted_at ?? null, `${choice} undone`).toBeNull()
  }
})

// T5.4: a move to a time already past sets no one-off reminder (it would fire at once).
it('moving an instance to a time already past sets no one-off reminder', async () => {
  const h = await reminding()
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  await moveInstance(h, '13:00', '08:00', { today: T })
  expect((await db.habitInstances.get(instanceId(h, T, '13:00')))?.moved_to).toBe('08:00')
  expect(await db.reminders.get(instanceReminderId(instanceId(h, T, '13:00')))).toBeUndefined()
})

// C2: after a Times edit, a reminder whose time has no literal instance acts on its stand-in (dayInstances' matching), never another instance.
it('Done on a reminder whose time a stand-in now serves acts on that stand-in, or on nothing', async () => {
  const h = await reminding()
  await checkInInstance(h, '09:00', false, { today: T })
  await moveInstance(h, '13:00', '13:30', { today: T })
  // 09:00 (done) stands in for 10:00, 13:00 (moved, pending) for 14:00.
  await updateTask(h, { habit_times: ['10:00', '14:00', '18:00'] })
  expect(await applyReminderAction(habitReminderId(h), 'done', at(10, 1))).toBe(true)
  expect(await db.habitInstances.get(instanceId(h, T, '18:00'))).toBeUndefined()
  expect(await db.habitInstances.get(instanceId(h, T, '10:00'))).toBeUndefined()
  await applyReminderAction(habitExtraReminderId(h, 1), 'done', at(14, 1))
  expect((await db.habitInstances.get(instanceId(h, T, '13:00')))?.outcome).toBe('done')
  expect(await db.habitInstances.get(instanceId(h, T, '14:00'))).toBeUndefined()
  expect(await db.habitInstances.get(instanceId(h, T, '18:00'))).toBeUndefined()
})

// C8: Move to… from a Today row opens at the time the row shows, the moved one when moved.
it('Move to… from a moved instance\'s Today row prefills its moved time; confirming keeps the move', async () => {
  const h = await threeTimes()
  await moveInstance(h, '09:00', '15:00', { today: T })
  resetPanel()
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const row = () => document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@09:00"]`)
  const item = (a: string) => document.querySelector<HTMLElement>(`[data-occurrence-action="${a}"]`)
  await waitFor(() => !!row(), 'the moved instance row')
  await act(async () => { row()!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })) })
  await waitFor(() => !!item('move'), 'Move to…')
  await click(item('move')!)
  await waitFor(() => !!document.querySelector('[data-move-occurrence]'), 'the dialog')
  const form = document.querySelector<HTMLFormElement>('[data-move-occurrence]')!
  expect(form.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('15:00')
  await act(async () => { form.requestSubmit() })
  await flush()
  expect((await db.habitInstances.get(instanceId(h, T, '09:00')))?.moved_to).toBe('15:00')
  await r.unmount()
})

// C10/C18: saving the form answers the moved instances' one-off reminders in the same batch (D5).
it('saving Remind Off deletes a moved instance\'s one-off reminder; a new lead time moves its fire time; one Undo', async () => {
  const h = await reminding()
  await moveInstance(h, '13:00', '16:30', { today: T })
  const rid = instanceReminderId(instanceId(h, T, '13:00'))
  expect((await db.reminders.get(rid))?.fire_at).toBe(at(16, 30))
  const form = { title: 'Stretch', rule: 'every day', tiny: '', anchor: '', part: null, times: ['09:00', '13:00', '18:00'] }
  await makeHabit(h, { ...form, remindBefore: 15 }, T)
  expect((await db.reminders.get(rid))?.fire_at).toBe(at(16, 15))
  expect((await db.reminders.get(rid))?.deleted_at ?? null).toBeNull()
  const off = await makeHabit(h, { ...form, remindBefore: null }, T)
  expect((await db.reminders.get(rid))?.deleted_at).toBeTruthy()
  expect((await db.reminders.get(habitReminderId(h)))?.deleted_at).toBeTruthy()
  await undoBatch(off!.entry!.id)
  expect((await db.reminders.get(rid))?.deleted_at ?? null).toBeNull()
})

it('retimes a single firing, supports a second move and Undo, then restores the schedule tomorrow', async () => {
  const due = { date: T, time: '09:00' }
  const h = await createTask({ title: 'Read', due, recurrence: 'every day' })
  await updateTask(h, { habit: true, habit_times: ['09:00'] })
  await mutateMany(planTimesReminders(h, due, ['09:00'], 10, [], Date.now()))
  const fire = async () => (await db.reminders.get(habitReminderId(h)))?.fire_at
  await moveInstance(h, '09:00', '11:00')
  expect(await fire()).toBe(new Date(2026, 10, 11, 10, 50).getTime())
  const again = await moveInstance(h, '09:00', '16:30')
  expect(await fire()).toBe(new Date(2026, 10, 11, 16, 20).getTime())
  await undoBatch(again!.entry!.id)
  expect(await fire()).toBe(new Date(2026, 10, 11, 10, 50).getTime())
  await checkIn(h, false)
  expect(await fire()).toBe(new Date(2026, 10, 12, 8, 50).getTime())
})

it('keeps the moved firing through check-in Undo and reminder edits until rollover', async () => {
  const due = { date: T, time: '09:00' }
  const h = await createTask({ title: 'Read', due, recurrence: 'every day' })
  const form = { title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null, times: ['09:00'] }
  await makeHabit(h, { ...form, remindBefore: 0 }, T)
  const reminder = () => db.reminders.get(habitReminderId(h))
  await moveInstance(h, '09:00', '11:00')
  await makeHabit(h, form, T)
  expect((await reminder())?.fire_at).toBe(at(11, 0))
  await makeHabit(h, { ...form, remindBefore: 15 }, T)
  expect((await reminder())?.fire_at).toBe(at(10, 45))
  await makeHabit(h, { ...form, remindBefore: null }, T)
  expect((await reminder())?.deleted_at).toBeTruthy()
  await makeHabit(h, { ...form, remindBefore: 10 }, T)
  expect(await reminder()).toMatchObject({ fire_at: at(10, 50), deleted_at: null })
  const done = await checkIn(h, false)
  expect((await reminder())?.fire_at).toBe(new Date(2026, 10, 12, 8, 50).getTime())
  await undoBatch(done!.entry!.id)
  expect((await reminder())?.fire_at).toBe(at(10, 50))
})

it('retimes only the moved water reminder on edit and Undo of a shared check-in', async () => {
  const h = await createTask({ title: 'Water', due: { date: T, time: '09:00' }, recurrence: 'every day' })
  const form = { title: 'Water', rule: 'every day', tiny: '', anchor: '', part: null, times: ['09:00', '13:00'], amount: { goal: 1, unit: 'cup', step: 1 } }
  await makeHabit(h, { ...form, remindBefore: 0 }, T)
  await moveInstance(h, '13:00', '16:30')
  await makeHabit(h, { ...form, remindBefore: 10 }, T)
  const later = () => db.reminders.get(habitExtraReminderId(h, 1))
  expect(await later()).toMatchObject({ fire_at: at(16, 20), offset_minutes: 230 })
  const done = await checkIn(h, false)
  await undoBatch(done!.entry!.id)
  expect((await later())?.fire_at).toBe(at(16, 20))
  expect((await db.reminders.get(habitReminderId(h)))?.fire_at).toBe(at(8, 50))
})

it('leaves the second legacy reminder alone when undoing a check-in after moving the first', async () => {
  const due = { date: T, time: '09:00' }
  const h = await createTask({ title: 'Read', due, recurrence: 'every day' })
  await updateTask(h, { habit: true })
  await mutateMany(planTimesReminders(h, due, ['09:00', '13:00'], 0, [], Date.now()))
  await moveInstance(h, '09:00', '11:00')
  const done = await checkIn(h, false)
  await undoBatch(done!.entry!.id)
  expect((await db.reminders.get(habitReminderId(h)))?.fire_at).toBe(at(11, 0))
  expect((await db.reminders.get(habitExtraReminderId(h, 1)))?.fire_at).toBe(at(13, 0))
})

it('can drag the new regular time after editing a previously moved habit', async () => {
  const h = await createTask({ title: 'Read', due: { date: T, time: '09:00' }, recurrence: 'every day' })
  const form = { title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null, remindBefore: 0 as const }
  await makeHabit(h, { ...form, times: ['09:00'] }, T)
  await moveInstance(h, '09:00', '11:00')
  await makeHabit(h, { ...form, times: ['10:00'] }, T)
  await moveInstance(h, '10:00', '12:00')
  expect((await db.reminders.get(habitReminderId(h)))?.fire_at).toBe(at(12, 0))
  expect((await db.tasks.get(h))?.due?.time).toBe('10:00')
})
