// Activity write actions (OpenSpec change activities, D2, D3): every write goes
// through the op log and works offline. A log adds to this device's own tally
// of the day with an Undo offer; an effect is a row of its own.
import { checkLinkedHabits } from './activityLinks'
import { linkInputs } from './activityLinkActions'
import { earlierTotal, effectiveTallies, logId, originalTallies } from './linkedActivities'
import { hlcNow } from './hlc'
import { ACTIVITY_CHECK_IN } from './habits'
import { db } from './db'
import { logicalToday } from './dates'
import { applyChanges } from './habitActions'
import { tallyId, type AmountChange } from './habitAmounts'
import { isOpenActivity, servingOf, amountText, planActivityLog } from './activities'
import { uuid } from './ids'
import { getDeviceId, mutateMany, planTask, trackingStops, type Change } from './ops'
import { t } from './i18n'
import { withTallyLock } from './tallyLock'
import { touchHabit } from './habitTouched'
import type { Effect, HabitTally, Task } from './types'

export interface ActivityInput {
  title: string
  /** The unit an amount is in, such as g or £; "" for a count. */
  unit: string
  /** The usual serving one tap logs. */
  serving: number
  icon?: string
  color?: string
  labels?: string[]
}

function activityPatch(input: Partial<ActivityInput>): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (input.title !== undefined) patch.title = input.title.trim()
  if (input.unit !== undefined) patch.habit_unit = input.unit.trim()
  if (input.serving !== undefined) patch.habit_step = input.serving > 0 ? input.serving : 1
  if (input.icon !== undefined) patch.habit_icon = input.icon
  if (input.color !== undefined) patch.habit_color = input.color
  if (input.labels !== undefined) patch.labels = input.labels
  return patch
}

/** Create an activity: a habit with the activity flag, no schedule, project or reminders (D1). */
export async function createActivity(input: ActivityInput): Promise<string> {
  const planned = await planTask({ title: input.title.trim(), project_id: null })
  await mutateMany([{ entity: 'task', entityId: planned.id, patch: { ...planned.change.patch, habit: true, habit_activity: true, ...activityPatch(input) } }])
  return planned.id
}

export function updateActivity(id: string, input: Partial<ActivityInput>): Promise<void> {
  return mutateMany([{ entity: 'task', entityId: id, patch: activityPatch(input) }])
}

/** Delete an activity as one undoable batch; its effects are hidden while it is deleted and come back with it. */
export async function deleteActivity(a: Pick<Task, 'id' | 'title'>, now = Date.now()) {
  // Undo restores the activity, not the timer.
  const stops = await trackingStops(a.id, now)
  if (stops.length) await mutateMany(stops)
  return applyChanges([{ entity: 'task', entityId: a.id, patch: { deleted_at: now } }], t('Deleted {title}', { title: a.title }))
}

/**
 * Log an activity (D2): `{ add }` logs an amount (the usual serving by
 * default), `{ exact }` sets the day's total. Returns the undo entry and its
 * label for the toast, or null when nothing was logged.
 */
export function logActivity(id: string, how?: AmountChange, opts: { date?: string; today?: string; now?: number; note?: string; checkin?: string } = {}) {
  return withTallyLock(() => logActivityNow(id, how, opts))
}

/** `checkin`: the habit check-in record the log belongs to (fork change checkin-activities). */
type LogOpts = { date?: string; today?: string; now?: number; note?: string; checkin?: string }

/** One activity's log as changes, with the toast's words and the habits it settled today; null when nothing would be logged. */
async function planLog(id: string, how: AmountChange | undefined, opts: LogOpts, settled: Set<string>) {
  const activity = await db.tasks.get(id)
  if (!activity) return null
  const today = opts.today ?? logicalToday()
  const change = how ?? { add: servingOf(activity) }
  let tallies: readonly HabitTally[] = await db.habitTallies.where('series_id').equals(id).toArray()
  if ('exact' in change) {
    const inputs = await linkInputs()
    tallies = inputs.effects.some((e) => e.target_id === id)
      ? effectiveTallies(inputs.tasks, inputs.effects, inputs.tallies) : originalTallies(tallies)
  }
  const plan = planActivityLog(activity, tallies, opts.date ?? today, change, await getDeviceId(), opts.now ?? hlcNow(), today, uuid(), opts.note)
  if (!plan) return null
  if (opts.checkin && 'add' in change) plan.changes[0].patch.checkin_id = opts.checkin
  const unit = activity.habit_unit ?? ''
  const label = 'add' in change
    ? t('Logged {amount} {title}', { amount: amountText(change.add, unit), title: activity.title })
    : t('{title}: {amount}', { title: activity.title, amount: amountText(plan.total, unit) })
  if ('add' in change) plan.changes.push(...await checkLinkedHabits(id, opts.date ?? today, today, opts.now ?? Date.now(), ACTIVITY_CHECK_IN + plan.changes[0].entityId, undefined, undefined, settled))
  return { changes: plan.changes, label }
}

/** Applies a log's changes; a habit it checks in today keeps its place in its open list (fork: habits-synced-settle). */
async function applyLog(changes: Change[], label: string, settled: Set<string>, onToday: boolean) {
  if (!onToday) return applyChanges(changes, label, { linksPlanned: true })
  const ends = [...settled].map(touchHabit)
  try {
    const r = await applyChanges(changes, label, { linksPlanned: true })
    for (const end of ends) end(!!r?.entry)
    return r
  } catch (err) {
    for (const end of ends) end(false)
    throw err
  }
}

async function logActivityNow(id: string, how: AmountChange | undefined, opts: LogOpts) {
  const settled = new Set<string>()
  const plan = await planLog(id, how, opts, settled)
  if (!plan) return null
  const today = opts.today ?? logicalToday()
  return applyLog(plan.changes, plan.label, settled, (opts.date ?? today) === today)
}

/**
 * Logs the usual serving of each of `ids` today as one batch with one Undo (activities-select).
 * Returns the undo entry and its label, or null when nothing was logged.
 */
export function logActivities(ids: readonly string[], opts: { today?: string; now?: number } = {}) {
  return withTallyLock(async () => {
    const settled = new Set<string>()
    const changes: Change[] = []
    let n = 0
    for (const id of ids) {
      const plan = await planLog(id, undefined, opts, settled)
      if (!plan) continue
      changes.push(...plan.changes)
      n++
    }
    if (n === 0) return null
    return applyLog(changes, t('{n, plural, one {Logged # activity} other {Logged # activities}}', { n }), settled, true)
  })
}

type EntryEdit = { date: string; amount: number; note: string }

/** A day is part of the immutable key. Move by replacing the row in one undoable batch. */
export function editActivityLog(original: HabitTally, edit: EntryEdit | null, today = logicalToday()) {
  return withTallyLock(async () => {
    const row = await db.habitTallies.get(original.id)
    if (!row || row.deleted_at || !row.date || row.count <= 0 || row.series_id !== original.series_id) return null
    const activity = await db.tasks.get(row.series_id)
    if (!activity || !isOpenActivity(activity)) return null
    // Only the winner owns the edit. Undo must not revive losing versions.
    const versions = await db.habitTallies.where('series_id').equals(row.series_id)
      .filter((x) => logId(x) === logId(row)).toArray()
    if (originalTallies(versions)[0]?.id !== row.id) return null
    const remove: Change = { entity: 'habit_tally', entityId: row.id, patch: { deleted_at: Date.now() } }
    if (!edit) {
      remove.patch.log_revision = hlcNow()
      return applyChanges([remove], t('Removed log for {title}', { title: activity.title }))
    }
    if (!edit.date || edit.date > today || !Number.isFinite(edit.amount) || edit.amount <= 0) return null
    const label = t('Updated log for {title}', { title: activity.title })
    const note = edit.note.trim()
    const changedAmount = edit.amount !== original.count
    const changedNote = note !== (original.note ?? '')
    if (edit.date !== row.date) {
      const origin = { log_origin: logId(row), log_revision: hlcNow() }
      // The server fixes a tally's date and device at creation. Carry the original
      // occurrence key on its replacement, including through subsequent moves.
      if (earlierTotal(row) || /^(?:moved:|task:|habit:)/.test(row.device)) {
        const device = row.device.startsWith('moved:') ? row.device : `moved:${row.date}:${row.device}`
        const patch = { ...origin, series_id: row.series_id, date: edit.date, device, count: changedAmount ? edit.amount : row.count,
          note: changedNote ? note : row.note, created_at: row.created_at, deleted_at: null, ...(row.checkin_id ? { checkin_id: row.checkin_id } : {}) }
        const entityId = tallyId(activity.id, edit.date, device)
        return applyChanges([remove, { entity: 'habit_tally', entityId, patch }], label)
      }
      const plan = planActivityLog(activity, [], edit.date, { add: changedAmount ? edit.amount : row.count },
        await getDeviceId(), row.created_at || Date.now(), today, uuid(), changedNote ? note : row.note)
      // A log inside a check-in stays inside it when its day moves (checkin-activities).
      if (plan) Object.assign(plan.changes[0].patch, origin, row.checkin_id ? { checkin_id: row.checkin_id } : {})
      return plan && applyChanges([remove, ...plan.changes], label)
    }
    if (!changedAmount && !changedNote) return null
    const patch = { ...(changedAmount ? { count: edit.amount, log_revision: hlcNow() } : {}), ...(changedNote ? { note } : {}) }
    return applyChanges([{ entity: 'habit_tally', entityId: row.id, patch }], label)
  })
}

/** Change or clear a day's total (never below zero), with Undo. */
export function setDayTotal(id: string, date: string, total: number, opts: { today?: string; now?: number } = {}) {
  return logActivity(id, { exact: Math.max(0, total) }, { ...opts, date })
}

export type EffectTarget = { kind: 'measure' | 'goal' | 'stat'; id: string }

/**
 * Log a one-off (fork change activity-one-off): an activity of its own, marked one-off so no
 * list, picker or search offers it again, with its effects, logged once on `date`. One
 * undoable batch; returns the undo entry and its label for the toast, or null.
 */
export function logOneOff(input: { title: string; date: string; effects: readonly { target: EffectTarget; amount: number }[] }, opts: { today?: string; now?: number } = {}) {
  return withTallyLock(async () => {
    const title = input.title.trim()
    const today = opts.today ?? logicalToday()
    const now = opts.now ?? Date.now()
    if (!title || !input.date || input.date > today) return null
    const planned = await planTask({ title, project_id: null })
    const patch = { ...planned.change.patch, habit: true, habit_activity: true, habit_one_off: true, habit_unit: '', habit_step: 1 }
    const activity = { ...patch, id: planned.id } as unknown as Task
    const plan = planActivityLog(activity, [], input.date, { add: 1 }, await getDeviceId(), now, today, uuid())
    if (!plan) return null
    const changes: Change[] = [
      { entity: 'task', entityId: planned.id, patch },
      ...input.effects.filter((e) => Number.isFinite(e.amount) && e.amount !== 0).map((e, i): Change => ({ entity: 'effect', entityId: uuid(), patch: {
        source_kind: 'activity', source_id: planned.id, target_kind: e.target.kind, target_id: e.target.id, amount: e.amount, position: now + i, created_at: now, deleted_at: null,
      } })),
      ...plan.changes,
    ]
    return applyChanges(changes, t('Logged {title}', { title }))
  })
}

/** What logging one unit of an activity moves (D3). */
export async function addEffect(sourceId: string, target: EffectTarget, amount: number, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{ entity: 'effect', entityId: id, patch: { source_kind: 'activity', source_id: sourceId, target_kind: target.kind, target_id: target.id, amount, position: now, created_at: now, deleted_at: null } }])
  return id
}

export function updateEffect(id: string, patch: Partial<Pick<Effect, 'amount' | 'target_kind' | 'target_id'>>): Promise<void> {
  return mutateMany([{ entity: 'effect', entityId: id, patch }])
}

/** Remove an effect with Undo. */
export function removeEffect(id: string, now = Date.now()) {
  const changes: Change[] = [{ entity: 'effect', entityId: id, patch: { deleted_at: now } }]
  return applyChanges(changes, t('Removed the effect'))
}
