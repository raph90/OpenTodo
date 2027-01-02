// Habit actions with the Undo toast (OpenSpec change habits-home): shared by the
// Habits screen, the Today strip and the habit's page. The planning loads on first
// use, so the Today strip adds almost nothing to the first load.
import type { DayChoice } from '../../lib/habitActions'
import { logicalToday } from '../../lib/dates'
import { ACTION_TOAST_MS, showBulkToast, showUndoToast } from '../bulk/toastStore'
import { openAddAmount } from './amountStore'
import { success } from '../motion'
import { offerReadings } from '../../lib/habitReadingActions'
import { settledHere } from '../../lib/habitTouched'

/** Check in (or the tiny version) with the Undo toast and the haptic tick. */
export async function checkInWithUndo(seriesId: string, tiny: boolean): Promise<void> {
  const { asksAmount, checkIn } = await import('../../lib/habitActions')
  // A habit that asks how much opens the amount field instead (habit-ask-amount D1).
  const today = logicalToday()
  if (await asksAmount(seriesId)) return openAddAmount(seriesId, today)
  const r = await settledHere(seriesId, () => checkIn(seriesId, tiny, { today }))
  if (r?.entry) { success(); showUndoToast(r.label, r.entry.id) }
  // "How did it go?" opens under what made the check-in (habit-notes D2).
  if (r?.recordId && r.recordId !== seriesId) (await import('./checkInNoteStore')).offerNote(seriesId, r.recordId)
  if (r?.entry) await offerReadings(seriesId, r.entry.id, today)
}

/** Whether `date` is today's day of `seriesId`: the logical day, or the occurrence key a zoned habit checks today. */
async function isTodayOf(seriesId: string, date: string): Promise<boolean> {
  const today = logicalToday()
  if (date === today) return true
  const [{ getTask }, { habitCheckDay }, { lineageRows }] = await Promise.all([import('../../lib/localData'), import('../../lib/habitDay'), import('../../lib/lineageRows')])
  const series = await getTask(seriesId)
  return !!series && habitCheckDay(series, today, await lineageRows(seriesId)) === date
}

/**
 * The Undo toast of a check-in taken back, cleared, skipped or failed: when the check-in held
 * activities (checkin-activities), they stay, and the toast offers to remove them too.
 */
export async function undoKeepingActivities(label: string, undoId: string | null, tied: { recordId: string; n: number } | null): Promise<void> {
  if (!tied || !undoId) return showUndoToast(label, undoId)
  const { t } = await import('../../lib/i18n')
  showBulkToast(label, undoId, { ttl: ACTION_TOAST_MS * 2, action: { label: t('{n, plural, one {Remove its activity} other {Remove its # activities}}', { n: tied.n }), run: () => {
    // Through act(): a failed write says so instead of vanishing with the toast (PR 218 review).
    void import('../actionError').then(({ act }) => act(import('../../lib/checkInActivities')
      .then(({ removeCheckInActivities }) => removeCheckInActivities(tied.recordId))
      .then((x) => { if (x?.entry) showUndoToast(x.label, x.entry.id) })))
  } } })
}

/**
 * The Undo toast of an amount change: when lowering the amount took away a check-in that held
 * activities, it offers to remove them (PR 218 review); otherwise the plain toast.
 */
export async function amountChangeToast(label: string, undoId: string, tied: { recordId: string; n: number } | null): Promise<void> {
  const cleared = !!tied && !(await (await import('../../lib/checkInActivities')).isKeptCheckIn(tied.recordId))
  return undoKeepingActivities(label, undoId, cleared ? tied : null)
}

/** Set a past day (or an avoidance habit's day) with the Undo toast. */
export async function pickDay(seriesId: string, date: string, choice: DayChoice): Promise<void> {
  const { setPastDay } = await import('../../lib/habitActions')
  const ends = choice === 'clear' || choice === 'skipped' || choice === 'failed' || choice === 'slipped'
  const tied = ends ? await (await import('../../lib/checkInActivities')).checkInWithActivities(seriesId, date) : null
  // Only today's mark decides where the habit is listed: the logical day, or a zoned habit's key for it.
  const r = await isTodayOf(seriesId, date) ? await settledHere(seriesId, () => setPastDay(seriesId, date, choice)) : await setPastDay(seriesId, date, choice)
  if (r?.entry) await undoKeepingActivities(r.label, r.entry.id, tied)
  if (r?.entry && (choice === 'done' || choice === 'tiny')) await offerReadings(seriesId, r.entry.id, date)
  if (choice === 'slipped' && r?.recordId) (await import('./checkInNoteStore')).offerNote(seriesId, r.recordId)
  if (choice === 'clear') {
    const notes = await import('./checkInNoteStore')
    if (notes.pendingFor(seriesId)) notes.closeNote()
  }
}

/** Subtract a step from today's amount, or add one (habit-targets D2), with the Undo toast. */
export async function stepAmount(seriesId: string, step: number): Promise<void> {
  const { asksAmount, changeAmount } = await import('../../lib/habitActions')
  const today = logicalToday()
  if (step > 0 && await asksAmount(seriesId)) return openAddAmount(seriesId, today)
  const tied = step < 0 ? await (await import('../../lib/checkInActivities')).checkInWithActivities(seriesId, today) : null
  const r = await settledHere(seriesId, () => changeAmount(seriesId, { add: step }, { today }))
  if (r?.entry) await amountChangeToast(r.label, r.entry.id, tied)
  if (r?.entry && step > 0) await offerReadings(seriesId, r.entry.id, today)
}

/** Take back today's check-in (habits-complete D4) with the Undo toast. */
export async function uncheckWithUndo(seriesId: string): Promise<void> {
  const { uncheckToday } = await import('../../lib/habitActions')
  const tied = await (await import('../../lib/checkInActivities')).checkInWithActivities(seriesId)
  const r = await settledHere(seriesId, () => uncheckToday(seriesId))
  if (!r?.entry) return
  await undoKeepingActivities(r.label, r.entry.id, tied)
  // The check-in it was offered for is gone: so is "How did it go?" (habit-notes D2).
  const notes = await import('./checkInNoteStore')
  if (notes.pendingFor(seriesId)) notes.closeNote()
}

/** Skip today (habits-complete D5) with the Undo toast; `failed` marks it failed instead (habit-failed D1). */
export async function skipWithUndo(seriesId: string, failed = false): Promise<void> {
  const { skipToday } = await import('../../lib/habitActions')
  const r = await settledHere(seriesId, () => skipToday(seriesId, { failed }))
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}

/** Check in one of the day's instances (habit-times D3; null: the next pending one) with the Undo toast. */
export async function checkInInstanceWithUndo(seriesId: string, time: string | null, tiny = false): Promise<void> {
  const { checkInInstance } = await import('../../lib/habitInstanceActions')
  const today = logicalToday()
  const r = await settledHere(seriesId, () => checkInInstance(seriesId, time, tiny, { today }))
  if (r?.entry) { success(); showUndoToast(r.label, r.entry.id) }
  // The instance that kept the day checked it in: "How did it go?" as after any check-in (habit-notes D2).
  const recordId = r && 'recordId' in r ? r.recordId : null
  if (recordId && recordId !== seriesId) (await import('./checkInNoteStore')).offerNote(seriesId, recordId)
  if (r?.entry) await offerReadings(seriesId, r.entry.id, today)
}

/** Skip one of the day's instances (habit-times D3) with the Undo toast. */
export async function skipInstanceWithUndo(seriesId: string, time: string | null): Promise<void> {
  const { skipInstance } = await import('../../lib/habitInstanceActions')
  const r = await settledHere(seriesId, () => skipInstance(seriesId, time))
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}

/** Move one of the day's instances within its day (habit-times D3) with the Undo toast. */
export async function moveInstanceWithUndo(seriesId: string, time: string, to: string): Promise<void> {
  const { moveInstance } = await import('../../lib/habitInstanceActions')
  const r = await moveInstance(seriesId, time, to)
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}
