// Acting on a habit (OpenSpec change habits-home, design D5, D6, D7): checking in
// (full or the tiny version), editing a past day, graduating and resuming, and
// creating or turning a task into a habit. The planners are pure functions of the
// local rows; the actions apply them as one batch with one Undo, locally first, so
// everything works offline and converges as ordinary field operations.
import { activityEdits, type ActivityEdit } from './activityLinks'
import { addDaysISO, logicalToday } from './dates'
import { db, tableOf } from './db'
import { dayKey, habitDays, habitGoal, habitRule, habitStep, habitTarget, habitViewDate, historyRoot, isAvoidHabit, isOpenHabit, isGraduated, pieceFor, scheduled, type HabitMode } from './habits'
import { planAmount, type AmountChange } from './habitAmounts'
import { habitCheckDay } from './habitDay'
import { lineageOf } from './lineage'
import { occurrenceId, pieceId } from './ids'
import { lineageRows } from './lineageRows'
import { canEditTask, membershipMap } from './sharing'
import { nextFree } from './occurrences'
import { actOnOccurrenceUndoable, type OccurrenceResult } from './occurrenceActions'
import { getDeviceId, planTask, type Change } from './ops'
import { canonicalOf, compatibleRule, firstOccurrence, parseRule } from './recurrence'
import { isRecordOf, recordDate, recordFields, seriesBudget } from './recurring'
import { copyReminders } from './seriesPlan'
import { endedRule } from './seriesSplit'
import type { Due, HabitInstance, Reminder, Task } from './types'
import { applyBatch } from './undo'
import type { ProposedChange } from './assistantTypes'
import { t } from './i18n'
import { atDue, habitExtraReminderId, habitReminderId, MAX_REMIND_ALSO, minutesOf } from './habitReminders'

export type { DayChoice } from './habitLog'
import type { DayChoice } from './habitLog'
import { dayChoiceFor, planLog, planPastDay, planSetDay, planUncheck, scheduledToday } from './habitLog'
import { relativeFireAt } from './reminderTime'
import { dayInstances, instanceId, planInstance } from './habitInstances'
import { habitTimesOf, hasInstances, instanceReminderId, normaliseTimes, planMovedReminder, planTimesReminders, remindBeforeOf, type RemindBefore } from './habitTimes'
import { withTallyLock } from './tallyLock'
import { linkChanges, type MeasureLinkEdit, type ReadingValue } from './habitMeasureLinks'

/** The last date the rule schedules before `today`, within a year; null when none. */
function lastScheduledBefore(series: Task, today: string): string | null {
  const rule = habitRule(series)
  if (!rule) return null
  const due = series.due?.date ?? today
  for (let d = addDaysISO(today, -1), i = 0; i < 366; i++, d = addDaysISO(d, -1)) if (scheduled(rule, due, d)) return d
  return null
}

/**
 * Graduate (D7): `habit_graduated_at` and the rule's `until` set to the last
 * scheduled date before today, in one batch, so older clients stop producing
 * occurrences too. Null for a task that is not an ungraduated habit with a calendar rule.
 */
export function planGraduate(series: Task, now: number, today: string): Change[] | null {
  const rule = habitRule(series)
  if (!series.habit || !rule || isGraduated(series)) return null
  const until = lastScheduledBefore(series, today) ?? addDaysISO(today, -1)
  const ends = rule.until && rule.until < until ? rule.until : until
  return [{ entity: 'task', entityId: series.id, patch: { habit_graduated_at: now, recurrence: endedRule(rule, ends) } }]
}

/**
 * Resume (D7): a new piece of the lineage from the logical today, with the rule as
 * it was before graduating (without the `until`), due on its first scheduled date
 * on or after today that is not an exception. The graduated piece keeps its flag
 * and its records, so the days in between are outside every piece's range and read
 * as unscheduled. Null when the series is not graduated or has no calendar rule.
 */
export function planResume(series: Task, tasks: readonly Task[], now: number, today: string, reminders: readonly Reminder[] = []): { changes: Change[]; pieceId: string } | null {
  const rule = habitRule(series)
  if (!rule || !isGraduated(series) || !series.due) return null
  const text = canonicalOf({ ...rule, until: null })
  const own = parseRule(text)
  if (!own.ok) return null
  const b = seriesBudget(series, tasks, undefined, today)
  let first: string | null = firstOccurrence(own.rule, today)
  if (b.except.has(first)) first = nextFree(own.rule, first, today, today, -1, b.except)
  if (first === null) return null
  const id = pieceId(series.id, today)
  const base = series.due
  const due = base.time ? { date: first, time: base.time, ...(base.tz ? { tz: base.tz } : {}) } : { date: first }
  const fields: Record<string, unknown> = { ...recordFields(series, first, now, today) }
  delete fields.occurrence_date
  Object.assign(fields, {
    due, recurrence: compatibleRule(text, first), series_id: null, split_from: { series: series.id, date: today },
    created_at: now, completed_at: null, deleted_at: null, habit: true, habit_graduated_at: null,
    ...(series.habit_mode ? { habit_mode: series.habit_mode } : {}),
    ...(series.habit_tiny ? { habit_tiny: series.habit_tiny } : {}),
    ...(series.habit_anchor ? { habit_anchor: series.habit_anchor } : {}),
    // The card keeps its look (fork: habits-cards).
    ...(series.habit_color ? { habit_color: series.habit_color } : {}),
    ...(series.habit_icon ? { habit_icon: series.habit_icon } : {}),
    // A measured habit goes on measuring in its unit (habit-measure D1).
    ...(series.habit_measure ? { habit_measure: true, habit_unit: series.habit_unit } : {}),
    ...(series.rotation?.length ? { rotation: series.rotation } : {}),
    ...(series.notes_doc ? { notes_doc: series.notes_doc } : {}),
  })
  return { pieceId: id, changes: [{ entity: 'task', entityId: id, patch: fields }, ...copyReminders(series.id, id, due, reminders, now)] }
}

/** What the New habit form fills in (D9: title, how often, tiny version, anchor, part of the day). */
export interface HabitInput {
  historyStart?: string | null
  activityLinks?: ActivityEdit[]
  measureLinks?: MeasureLinkEdit[]
  title: string
  /** A calendar rule in any spelling the grammar accepts. */
  rule: string
  tiny: string
  anchor: string
  /** Morning, Afternoon, This Evening, or none (Any time). */
  part: 'morning' | 'afternoon' | 'evening' | null
  /** A palette hex, or "" for automatic (habits-polish D5); left out keeps the stored one. */
  color?: string
  /** An icon catalogue name, or "" for automatic (fork: habits-cards); left out keeps the stored one. */
  icon?: string
  /** Habit mode (habit-avoidance D1): '' (build) or 'avoid'; left out keeps the stored one. */
  mode?: HabitMode
  projectId?: string | null
  /** Times per week or month (habit-targets D1), with the rule every day; null for none; left out keeps the stored one. */
  target?: { count: number; period: 'week' | 'month' } | null
  /** A daily amount with its unit and step (habit-targets D2); null for none; left out keeps the stored one. */
  amount?: { goal: number; unit: string; step: number; /** The check button asks how much (habit-ask-amount D1). */ ask?: boolean } | null
  /** A measured habit with its unit (habit-measure D5); null for none; left out keeps the stored one. Not with an amount. */
  measure?: { unit: string } | null
  /** Remind me at (habits-complete D6): "HH:MM" sets the due time and the reminder, null clears them, left out keeps both. */
  remindAt?: string | null
  /** More times the same day, after Remind me's (GitHub issue #2459): "HH:MM" each, at most MAX_REMIND_ALSO; left out keeps them. */
  remindAlso?: string[]
  /** The habit's times (habit-times D7): "HH:MM" each; sets `habit_times`, the due time and the reminders; left out keeps them (RF4). */
  times?: string[]
  /** How long before each time it reminds (D5), null for off; left out keeps the stored setting. */
  remindBefore?: RemindBefore
}





/**
 * The writes of the later times (#2459) for a habit whose due (with its time) is `due`:
 * one relative reminder per time, at its minutes after the due time, the rest removed.
 * A time not after the due time on the same day is left out.
 */
export function planRemindAlso(taskId: string, due: Due, times: readonly string[], reminders: readonly Reminder[], now: number): Change[] {
  const base = due.time ? minutesOf(due.time) : null
  const offsets = base === null ? [] : [...new Set(times.map(minutesOf))].filter((m) => m > base && m < 24 * 60).sort((a, b) => a - b).map((m) => m - base).slice(0, MAX_REMIND_ALSO)
  const changes: Change[] = []
  for (let n = 1; n <= MAX_REMIND_ALSO; n++) {
    const id = habitExtraReminderId(taskId, n)
    const own = reminders.find((r) => r.id === id)
    const off = offsets[n - 1]
    if (off === undefined) {
      if (own && !own.deleted_at) changes.push({ entity: 'reminder', entityId: id, patch: { deleted_at: now } })
      continue
    }
    const fire = relativeFireAt(due, off)
    if (own && !own.deleted_at && own.kind === 'relative' && own.offset_minutes === off && own.fire_at === fire) continue
    changes.push({ entity: 'reminder', entityId: id, patch: own
      ? { kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
      : { task_id: taskId, kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null } })
  }
  return changes
}




/**
 * The writes of Remind me at (D6) for a habit whose due becomes `due`: a time sets the
 * due time and the derived reminder at 0 minutes; null removes the reminders at the due
 * time and the time itself. Returns the task's due patch (or undefined) and the reminder changes.
 */
export function planRemind(taskId: string, due: Due, remindAt: string | null, reminders: readonly Reminder[], now: number): { due?: Due; changes: Change[] } {
  if (remindAt === null) {
    // No Remind me: the later times go with it (#2459).
    const live = [...reminders.filter(atDue), ...reminders.filter((r) => !r.deleted_at && !atDue(r) && Array.from({ length: MAX_REMIND_ALSO }, (_, i) => habitExtraReminderId(taskId, i + 1)).includes(r.id))]
    if (!live.length) return { changes: [] }
    const { time: _time, ...rest } = due
    return { due: rest, changes: live.map((r) => ({ entity: 'reminder' as const, entityId: r.id, patch: { deleted_at: now } })) }
  }
  const next: Due = { ...due, time: remindAt }
  const id = habitReminderId(taskId)
  const fire = relativeFireAt(next, 0)
  const own = reminders.find((r) => r.id === id)
  const patch = own
    ? { kind: 'relative', offset_minutes: 0, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
    : { task_id: taskId, kind: 'relative', offset_minutes: 0, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null }
  return { due: next, changes: [{ entity: 'reminder', entityId: id, patch }] }
}

/**
 * The writes of the form's Times (habit-times D5, D7) for a habit whose due is `due`:
 * `habit_times`, the due time at the first time (none without times) and one reminder per time.
 */
function planTimes(taskId: string, due: Due, input: HabitInput & { times: string[] }, reminders: readonly Reminder[], now: number, records: readonly HabitInstance[] = []): { patch: Record<string, unknown>; changes: Change[]; times: string[]; before: RemindBefore } {
  const times = normaliseTimes(input.times)
  const { time: _time, ...date } = due
  const next: Due = times.length ? { ...due, time: times[0] } : date
  const before = input.remindBefore !== undefined ? input.remindBefore : remindBeforeOf({ id: taskId }, reminders)
  const patch: Record<string, unknown> = { habit_times: times, ...(next.time !== due.time ? { due: next } : {}) }
  const moves = times.length === 1 || input.amount ? records : []
  const changes = planTimesReminders(taskId, next, times, before, reminders, now, moves)
  return { patch, changes, times, before }
}

/**
 * The one-off reminders of today's moved instances after a form save (D5): each follows the
 * saved lead time, and goes with Remind Off, once the instance is answered, or when the habit
 * is no longer made of instances.
 */
function planMovedReminders(taskId: string, today: string, instances: boolean, before: RemindBefore, records: readonly HabitInstance[], reminders: readonly Reminder[], now: number): Change[] {
  return records.filter((r) => r.series_id === taskId && r.date === today && !r.deleted_at && r.moved_to).flatMap((r) => {
    const to = instances && r.outcome === 'open' ? r.moved_to : null
    return planMovedReminder(taskId, today, r.id, to, before, reminders.find((x) => x.id === instanceReminderId(r.id)), now)
  })
}

/**
 * Every day at… after a placement (OpenSpec change today-habit-deck D6): `to` becomes the habit's own
 * time in place of `from` (its set time; '' for an untimed habit), with the form's Times writes, and
 * today's placement record goes, its time being the habit's own now. A habit timed by its reminders
 * alone keeps that meaning: its Remind me time moves. Null when nothing changes.
 */
export function planEveryDayAt(task: Task, from: string, to: string, reminders: readonly Reminder[], records: readonly HabitInstance[], today: string, now: number): Change[] | null {
  if (!task.habit || !task.due || from === to) return null
  const own = reminders.filter((r) => r.task_id === task.id && !r.deleted_at)
  const times = habitTimesOf(task, own)
  // Today's placement of `from` goes, with its one-off reminder. One already answered moves its
  // outcome onto the new time's record, so today's 21:00 stays done (today-habit-deck D6).
  const placed = records.filter((r) => r.series_id === task.id && r.date === today && r.time === from && !r.deleted_at && (r.outcome === 'open' || from !== ''))
    .flatMap((r): Change[] => {
      const { id: _id, time: _time, moved_to: _moved, created_at: _created, deleted_at: _deleted, ...rest } = r
      // Only synced fields: local metadata such as `_clock` is no op field and the server refuses it.
      const answer = Object.fromEntries(Object.entries(rest).filter(([k]) => !k.startsWith('_')))
      const kept: Change[] = r.outcome === 'open' || from === '' ? [] : [{ entity: 'habit_instance', entityId: instanceId(task.id, today, to), patch: { ...answer, time: to, moved_to: null, created_at: now, deleted_at: null } }]
      return [
        { entity: 'habit_instance', entityId: r.id, patch: { deleted_at: now } },
        ...kept,
        ...own.filter((x) => x.id === instanceReminderId(r.id)).map((x): Change => ({ entity: 'reminder', entityId: x.id, patch: { deleted_at: now } })),
      ]
    })
  const next = from === '' || !times.length ? [to] : normaliseTimes(times.map((x) => (x === from ? to : x)))
  if (!task.habit_times?.length && times.length >= 2) {
    // A habit timed by its reminders: only `from` changes; the others keep their wall-clock times.
    const remind = planRemind(task.id, task.due, next[0], own, now)
    const due = remind.due ?? task.due
    return [{ entity: 'task', entityId: task.id, patch: remind.due ? { due } : {} }, ...remind.changes, ...planRemindAlso(task.id, due, next, own, now), ...placed]
  }
  const timed = planTimes(task.id, task.due, { times: next } as HabitInput & { times: string[] }, own, now, records)
  return [{ entity: 'task', entityId: task.id, patch: timed.patch }, ...timed.changes, ...placed]
}

/** Every day at…, with its own Undo. */
export async function everyDayAt(seriesId: string, from: string, to: string, today = logicalToday(), now = Date.now()) {
  const task = await db.tasks.get(seriesId)
  if (!task) return null
  const reminders = await db.reminders.where('task_id').equals(seriesId).toArray()
  const records = await db.habitInstances.where('series_id').equals(seriesId).toArray()
  const changes = planEveryDayAt(task, from, to, reminders, records, today, now)
  return changes ? apply(changes, t('{title} every day at {time}', { title: task.title, time: to })) : null
}

/** Why a habit cannot be made from a rule: none (ok), not a valid rule, or a completion-relative rule. */
export function habitRuleProblem(rule: string): 'invalid' | 'after-completion' | null {
  const p = parseRule(rule)
  if (!p.ok) return 'invalid'
  return p.rule.afterCompletion ? 'after-completion' : null
}

/** The habit fields of the form, as a task patch. */
function habitPatch(input: HabitInput): Record<string, unknown> {
  const avoid = input.mode === 'avoid'
  return {
    ...(input.historyStart !== undefined ? { habit_start_date: input.historyStart } : {}),
    habit: true, habit_tiny: avoid ? '' : input.tiny.trim(), habit_anchor: input.anchor.trim(),
    evening: input.part === 'evening', day_part: input.part === 'morning' || input.part === 'afternoon' ? input.part : null,
    ...(input.mode !== undefined ? { habit_mode: input.mode } : {}),
    ...(input.color !== undefined ? { habit_color: input.color } : {}),
    ...(input.icon !== undefined ? { habit_icon: input.icon } : {}),
    ...(input.target !== undefined ? { habit_target: !avoid && input.target ? Math.min(31, Math.max(1, Math.floor(input.target.count))) : 0, habit_period: !avoid ? (input.target?.period ?? '') : '' } : {}),
    ...(input.amount !== undefined ? {
      habit_amount: !avoid && input.amount && input.amount.goal > 0 ? input.amount.goal : 0,
      habit_unit: !avoid ? (input.amount?.unit.trim() ?? '') : '', habit_step: !avoid && input.amount && input.amount.step > 0 ? input.amount.step : 1,
      habit_ask: !avoid && !!input.amount?.ask,
    } : {}),
    // After the amount, so a measure's unit is the one written (habit-measure D5).
    ...(input.measure !== undefined ? { habit_measure: !!input.measure && !(input.amount && input.amount.goal > 0), ...(input.measure ? { habit_unit: input.measure.unit.trim() } : {}) } : {}),
  }
}

/**
 * Make it a habit (D9): the task keeps its calendar rule, or gets the form's; the flag,
 * tiny version, anchor and part of the day in the same batch. Null for a
 * completion-relative or invalid rule (the form asks for a calendar rule first).
 */
export function planMakeHabit(task: Task, input: HabitInput, today: string, reminders: readonly Reminder[] = [], now = Date.now(), records: readonly HabitInstance[] = []): Change[] | null {
  if (habitRuleProblem(input.rule)) return null
  const p = parseRule(input.rule)
  if (!p.ok) return null
  const patch: Record<string, unknown> = { ...habitPatch(input), title: input.title.trim() || task.title }
  // A repeating task without a due date gets its first date too (habits-polish D2):
  // without one a habit has no current occurrence, no check button and no numbers.
  const due = task.due ?? { date: firstOccurrence(p.rule, today) }
  if (!task.due) patch.due = due
  if (task.recurrence !== p.canonical) patch.recurrence = compatibleRule(p.canonical, due.date)
  const own = reminders.filter((r) => r.task_id === task.id)
  if (input.times !== undefined) {
    const timed = planTimes(task.id, due, { ...input, times: input.times }, own, now, records)
    const instances = hasInstances({ habit_times: timed.times, habit_amount: (patch.habit_amount as number | undefined) ?? task.habit_amount }, timed.times)
    const moved = planMovedReminders(task.id, today, instances, timed.before, records, own, now)
    return [{ entity: 'task', entityId: task.id, patch: { ...patch, ...timed.patch } }, ...timed.changes, ...moved]
  }
  if (input.remindAt === undefined && input.remindAlso === undefined) return [{ entity: 'task', entityId: task.id, patch }]
  const remind = input.remindAt === undefined ? { due: undefined, changes: [] as Change[] } : planRemind(task.id, due, input.remindAt, own, now)
  if (remind.due) patch.due = remind.due
  // The later times follow the (new) due time; none without Remind me (#2459).
  const timed = remind.due ?? due
  const also = input.remindAlso !== undefined && input.remindAt !== null ? planRemindAlso(task.id, timed, input.remindAlso, own, now) : []
  return [{ entity: 'task', entityId: task.id, patch }, ...remind.changes, ...also]
}

/** The rule the form proposes for a task (D9): its own rule (a completion-relative one is then refused), else `every day`. */
export function proposedRule(task: Pick<Task, 'recurrence'> | null | undefined): string {
  return task?.recurrence || 'every day'
}

// ---- the actions (one batch, one Undo) ----

async function apply(changes: Change[], label: string, options: { linksPlanned?: boolean; tallyLocked?: boolean; publishLater?: boolean } = {}) {
  await getDeviceId()
  const proposed: ProposedChange[] = []
  for (const c of changes) {
    const local = await tableOf(c.entity).get(c.entityId)
    proposed.push({ entity: c.entity, entityId: c.entityId, patch: c.patch, ...(local ? {} : { create: true }) })
  }
  const entry = await applyBatch(proposed, { source: 'action', label, ...options })
  return entry ? { entry, label } : null
}

/** One batch of changes with an Undo offer (habit-times D4: an instance's own write). */
export { apply as applyChanges }

/** Whether the habit's check button asks how much to add (habit-ask-amount D1): an amount habit with `habit_ask`. */
export async function asksAmount(seriesId: string): Promise<boolean> {
  const series = await db.tasks.get(seriesId)
  return !!series?.habit_ask && habitGoal(series) > 0
}

/**
 * Check in the current occurrence (D5): completes it exactly as completing the task does; `tiny` logs the tiny version.
 * An amount habit adds its step to today instead (habit-targets D2), checking in once the amount is reached.
 * An avoidance habit never checks in or moves its anchor date (slips are logged via setPastDay).
 */
export async function checkIn(seriesId: string, tiny = false, opts: { now?: number; today?: string; extra?: Change[] } = {}): Promise<OccurrenceResult | null> {
  const series = await db.tasks.get(seriesId)
  if (series && isAvoidHabit(series)) return null
  if (series && habitGoal(series)) {
    const r = await changeAmount(seriesId, { add: habitStep(series) }, opts)
    return r ? { ...r, recordId: null } : null
  }
  const localToday = opts.today ?? logicalToday()
  const rows = await lineageRows(seriesId)
  const [day] = series ? habitDays(series, rows, localToday, localToday, localToday) : []
  const today = day ? dayKey(day) : localToday
  if (!today) return null
  const now = opts.now ?? Date.now()
  // Changes that go with the check-in, in its batch (habit-times D3: the instance that keeps the day).
  const extra = opts.extra ?? []
  // Even off schedule, a check-in answers only today. A second tap must not rewrite it (#3177).
  if (series && !habitTarget(series) && (day?.state === 'done' || day?.state === 'tiny')) return null
  // Today's planned check-in already logged Failed, Skipped or Slipped: Check in turns that day
  // Done, as the plan's day menu does, also on a habit with no free day left (PR 193 review).
  const planned = rows.find((r) => !r.deleted_at && r.plan_goal_id && r.completed_at && !!r.series_id && isRecordOf(r.series_id, r) && recordDate(r) === today)
  if (planned) {
    const r = await (await import('./goalPlanActions')).setPlannedDay(planned.id, tiny ? 'tiny' : 'done', { now, today: localToday, also: [...scheduledToday(rows, localToday, planned.id, now), ...extra] })
    return r ? { entry: r.entry, label: r.label, recordId: planned.id } : null
  }
  // Extra check-ins leave the next scheduled day alone. Target habits also log today when overdue.
  if (series && isOpenHabit(series) && series.due && (series.due.date > today || (habitTarget(series) && series.due.date < today))) {
    const changes = planPastDay(series, rows, today, tiny ? 'tiny' : 'done', now, today)
    if (!changes) return null
    const recordId = changes[0].entityId
    const r = await apply([...changes, ...scheduledToday(rows, localToday, recordId, now), ...extra], t('Checked in'))
    return r ? { ...r, recordId } : null
  }
  // A series left on a missed day: record today, not the missed day, and move past today (fork: habit-overdue-today).
  if (series?.due && series.due.date < today) {
    const log = planLog(series, rows, today, tiny ? 'tiny' : 'done', '', now, today)
    const recordId = occurrenceId(series.id, today)
    const r = Array.isArray(log) && await apply([...log, ...scheduledToday(rows, localToday, recordId, now), ...extra], t('Checked in'))
    if (r) return { ...r, recordId }
  }
  return actOnOccurrenceUndoable(seriesId, null, { kind: 'complete', ...(tiny ? { tiny: true } : {}) },
    { ...opts, today, also: async (recordId) => [...scheduledToday(rows, localToday, recordId, now), ...extra] })
}

interface AmountOptions {
  now?: number
  today?: string
  date?: string
  readings?: { submission: string; values: readonly ReadingValue[] }
}

/**
 * Whether completing `series` today is an overdue habit's check-in (checking-in an
 * overdue habit): an open habit without a target or an amount, due before `today`,
 * and scheduled on `today`. Cheap, from the row alone.
 */
export function isOverdueToday(series: Task, today: string): boolean {
  if (!series.habit || series.completed_at || series.deleted_at || habitTarget(series) || habitGoal(series) > 0) return false
  const rule = habitRule(series)
  return !!rule && !!series.due && series.due.date < today && scheduled(rule, series.due.date, today)
}

/**
 * An overdue habit's check-in from a list, the panel or a key: the same plan as
 * checkIn's (fork: habit-overdue-today), today gets the record and the series moves
 * past today. Null when it does not apply; the caller then completes as usual.
 */
export function planOverdueCheckIn(series: Task, rows: readonly Task[], tiny: boolean, now: number, today: string): Change[] | null {
  if (!isOverdueToday(series, today)) return null
  const log = planLog(series, rows, today, tiny ? 'tiny' : 'done', '', now, today)
  return Array.isArray(log) ? log : null
}

/** Add to, subtract from or set a day's amount (habit-targets D2) with an Undo offer. */
export function changeAmount(seriesId: string, how: AmountChange, opts: AmountOptions = {}) {
  return withTallyLock(() => changeAmountNow(seriesId, how, opts))
}

async function changeAmountNow(seriesId: string, how: AmountChange, opts: AmountOptions) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const today = opts.today ?? logicalToday()
  const rows = await lineageRows(seriesId)
  const ids = lineageOf(series, rows, true).map((p) => p.task.id)
  const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
  const now = opts.now ?? Date.now()
  const date = opts.date ?? today
  const plan = planAmount(series, rows, tallies, date, how, await getDeviceId(), now, today)
  if (!plan) return null
  const unit = series.habit_unit ?? ''
  const linked = opts.readings?.values.length ? await (await import('./habitReadingActions')).validatedReadingChanges(
    seriesId, opts.readings.submission, date, opts.readings.values, now,
  ) : []
  return apply([...plan.changes, ...linked], unit ? t('{amount} of {goal} {unit}', { amount: plan.amount, goal: plan.goal, unit }) : t('{amount} of {goal}', { amount: plan.amount, goal: plan.goal }), { tallyLocked: true })
}

/** Set a past day (D6) or an avoidance habit's day with an Undo offer. */
export function setPastDay(seriesId: string, date: string, choice: DayChoice, now = Date.now(), today = logicalToday()) {
  // Clear reads the day's tallies and zeroes them: under the tally lock, so a log
  // made at the same moment is not written back over it (PR #80 review).
  return withTallyLock(() => setPastDayNow(seriesId, date, choice, now, today))
}

async function setPastDayNow(seriesId: string, date: string, choice: DayChoice, now: number, today: string) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const outcome = dayChoiceFor(series, choice)
  if (!outcome) return null
  choice = outcome
  const rows = await lineageRows(seriesId)
  const piece = pieceFor(series, rows, date)
  const recordId = occurrenceId(piece.id, date)
  const record = rows.find((r) => r.id === recordId && !r.deleted_at)
  // Instance times and moved reminders belong to the day shown, not the occurrence key.
  const displayDate = habitViewDate(piece, date, undefined, record?.completed_at ? record.due : piece.due)
  const instances = await dayInstanceChanges(series, displayDate, choice, now)
  // An amount habit's Clear also zeroes the day's tallies (they are what the day reads from).
  const ids = lineageOf(series, rows, true).map((p) => p.task.id)
  const tallies = choice === 'clear' && habitGoal(series) > 0 ? await db.habitTallies.where('series_id').anyOf(ids).toArray() : []
  const checkDate = habitCheckDay(series, today, rows)
  // The overdue occurrence's own day moves the habit on (overdue-habit-past-days), judged by the calendar day;
  // any other day is recorded against the series day a check-in would take (habitCheckDay).
  const own = series.due?.date === date && date < today
  const changes = (own ? planSetDay(series, rows, date, choice, now, today, tallies) : planPastDay(series, rows, date, choice, now, checkDate, tallies)) ?? (instances.length ? [] : null)
  if (!changes) return null
  // Today set done (or tiny) stands for the habit's entries scheduled for today, as a check-in does (fork: habit-scheduled-entry).
  const kept = date === checkDate && (choice === 'done' || choice === 'tiny')
  const also = kept ? scheduledToday(rows, today, recordId, now) : []
  const label = choice === 'clear'
    ? (isAvoidHabit(series) && (record?.failed || record?.slipped) ? t('Slip cleared') : t('Day cleared'))
    : choice === 'slipped'
      ? t('Slip logged')
      : t('Day changed')
  const r = await apply([...changes, ...also, ...instances], label, { tallyLocked: true })
  return r ? { ...r, recordId: choice === 'clear' ? null : changes[0]?.entityId ?? null } : null
}

/**
 * What reopening a habit's day also takes back, as Clear does (setPastDay): the day's
 * instance records and, on an amount habit, its tallies, zeroed. For a caller holding
 * the tally lock, which keeps the day's record itself (a planned check-in, PR 192 review).
 */
export function reopenDayExtras(seriesId: string, date: string, now: number): Promise<Change[]> {
  return dayChoiceExtras(seriesId, date, 'clear', now)
}

/**
 * What a whole-day choice on a planned check-in also writes, as setPastDay does: the day's
 * instances set to Done or Tiny, or removed on Clear, moved instances' reminders quietened,
 * and on Clear an amount habit's tallies zeroed (PR 192 review).
 */
export async function dayChoiceExtras(seriesId: string, date: string, choice: DayChoice, now: number): Promise<Change[]> {
  const series = await db.tasks.get(seriesId)
  if (!series) return []
  const rows = await lineageRows(seriesId)
  // Instances live on the day shown, the occurrence key's day in the viewer's zone (PR 192 review);
  // tallies on the occurrence key, as setPastDay reads them.
  // A record of the series itself belongs to it even where a later piece covers the day (after
  // "This and following"): its day and instances follow its own series (PR 193 review).
  const own = rows.find((r) => r.id === occurrenceId(series.id, date) && !r.deleted_at)
  const piece = own ? series : pieceFor(series, rows, date)
  const record = own ?? rows.find((r) => r.id === occurrenceId(piece.id, date) && !r.deleted_at)
  // A planned record keeps its own due when completed, moved or not (PR 193 review).
  // The day is the occurrence key's, as the habit's days show it (recordsByDate, habitDays), with
  // the record's own time and zone; a record moved to another date stays on its key (PR 193 review).
  const shown = habitViewDate(piece, date, undefined, record?.due ?? piece.due)
  const instances = await dayInstanceChanges(series, shown, choice, now)
  if (choice !== 'clear' || habitGoal(series) <= 0) return instances
  const ids = new Set(lineageOf(series, rows, true).map((p) => p.task.id))
  const tallies = (await db.habitTallies.where('series_id').anyOf([...ids]).toArray()).filter((x) => x.date === date && !x.deleted_at && x.count > 0)
  return [...instances, ...tallies.map((x): Change => ({ entity: 'habit_tally', entityId: x.id, patch: { count: 0 } }))]
}

/**
 * A whole-day choice on a habit made of instances (habit-times D3): Done or Tiny sets every
 * instance to it, Clear removes every instance record of the day. None for any other habit.
 */
async function dayInstanceChanges(series: Task, date: string, choice: DayChoice, now: number): Promise<Change[]> {
  const day = await instanceDay(series, date)
  if (!day) return []
  const { times, records, reminders } = day
  // Every whole-day choice answers the moved instances: their one-off reminders go with it (D5).
  const quiet = movedQuiet(records, reminders, now)
  if (choice !== 'done' && choice !== 'tiny' && choice !== 'clear') return quiet
  // Clear: every live record of the day, a stand-in or dropped orphan included.
  if (choice === 'clear') return [...records.map((r): Change => ({ entity: 'habit_instance', entityId: r.id, patch: { deleted_at: now } })), ...quiet]
  return [...dayInstances(series.id, date, times, records).filter((i) => i.state !== choice).map((i) => planInstance(i, series.id, date, { outcome: choice, completed_at: now }, now)), ...quiet]
}

/** A habit day made of instances: its times, live records and reminders; null for any other habit. */
async function instanceDay(series: Task, date: string) {
  const reminders = (await db.reminders.where('task_id').equals(series.id).toArray()).filter((r) => !r.deleted_at)
  const times = habitTimesOf(series, reminders)
  if (!hasInstances(series, times)) return null
  const records = (await db.habitInstances.where('series_id').equals(series.id).toArray()).filter((r) => r.date === date && !r.deleted_at)
  return { times, records, reminders }
}

/** The live one-off reminders of the day's moved instances, deleted (habit-times D5). */
function movedQuiet(records: readonly { id: string; moved_to: string | null }[], reminders: readonly Reminder[], now: number): Change[] {
  const live = new Set(reminders.map((r) => r.id))
  return records.filter((r) => r.moved_to && live.has(instanceReminderId(r.id)))
    .map((r) => ({ entity: 'reminder', entityId: instanceReminderId(r.id), patch: { deleted_at: now } }))
}

/**
 * Write a day's note on its record (habit-notes D2), in its own batch so Undo takes
 * back the note and keeps the check-in. Null when the record is gone (undone).
 */
export async function setDayNote(recordId: string, text: string) {
  const record = await db.tasks.get(recordId)
  if (!record || record.deleted_at) return null
  const note = text.trim()
  if (note === (record.description ?? '').trim()) return null
  return apply([{ entity: 'task', entityId: recordId, patch: { description: note } }], note ? t('Note saved') : t('Note removed'))
}

/**
 * Set a kept day's number (habit-measure D2, D3), and its note when one is given, in
 * one batch with an Undo offer that keeps the check-in. null clears the number. Only
 * a live, completed, not skipped record takes a value.
 */
export async function setDayValue(recordId: string, value: number | null, note?: string) {
  const record = await db.tasks.get(recordId)
  if (!record || record.deleted_at || !record.completed_at || record.skipped || record.slipped || record.failed) return null
  const patch: Partial<Task> = {}
  if (value !== (record.habit_value ?? null)) patch.habit_value = value
  const text = note?.trim()
  if (text && text !== (record.description ?? '').trim()) patch.description = text
  if (!Object.keys(patch).length) return null
  return apply([{ entity: 'task', entityId: recordId, patch }], value === null ? t('Value removed') : t('Value saved'))
}

/** Graduate a habit (D7) with an Undo offer. */
export async function graduate(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  const changes = series ? planGraduate(series, now, today) : null
  return changes ? apply(changes, t('Habit graduated')) : null
}

/** Resume a graduated habit (D7) with an Undo offer. */
export async function resume(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const reminders = await db.reminders.where('task_id').equals(seriesId).toArray()
  const plan = planResume(series, await lineageRows(seriesId), now, today, reminders.filter((r) => !r.deleted_at))
  return plan ? apply(plan.changes, t('Habit resumed')) : null
}

/** Create a habit from the form (D9): one task, one batch, one Undo. */
export async function createHabit(input: HabitInput) {
  if (habitRuleProblem(input.rule) || (input.historyStart && input.historyStart > logicalToday())) return null
  const planned = await planTask({ title: input.title, recurrence: input.rule, project_id: input.projectId ?? null })
  const patch: Record<string, unknown> = { ...planned.change.patch, ...habitPatch(input) }
  const extra: Change[] = []
  if (input.times !== undefined) {
    const due = (patch.due as Due | null | undefined) ?? { date: firstOccurrence(input.rule, logicalToday()) }
    const timed = planTimes(planned.id, due, { ...input, times: input.times, remindBefore: input.remindBefore === undefined ? 0 : input.remindBefore }, [], Date.now())
    Object.assign(patch, timed.patch)
    extra.push(...timed.changes)
  } else if (input.remindAt) {
    const due = (patch.due as Due | null | undefined) ?? { date: firstOccurrence(input.rule, logicalToday()) }
    const remind = planRemind(planned.id, due, input.remindAt, [], Date.now())
    patch.due = remind.due
    extra.push(...remind.changes, ...planRemindAlso(planned.id, remind.due ?? due, input.remindAlso ?? [], [], Date.now()))
  }
  const r = await apply([{ entity: 'task', entityId: planned.id, patch }, ...extra, ...activityEdits(planned.id, input.activityLinks), ...linkChanges(planned.id, input.measureLinks ?? [], Date.now())], t('Habit created'))
  return r ? { ...r, id: planned.id } : null
}

/** Make an existing task a habit (D9), or save an edited habit (habits-polish D4), with an Undo offer. */
export async function makeHabit(taskId: string, input: HabitInput, today = logicalToday()) {
  const task = await db.tasks.get(taskId)
  if (!task || (input.historyStart && input.historyStart > today)) return null
  const history: Change[] = []
  if (task.split_from && input.historyStart !== undefined) {
    const root = historyRoot(task, await lineageRows(taskId))
    const memberships = await membershipMap()
    if (!root || !canEditTask(root, memberships) || !canEditTask(task, memberships)) {
      throw new Error(t('Cannot edit the original habit.'))
    }
    history.push({ entity: 'task', entityId: root.id, patch: { habit_start_date: input.historyStart } })
    input = { ...input, historyStart: undefined }
  }
  const reminders = input.remindAt !== undefined || input.remindAlso !== undefined || input.times !== undefined ? await db.reminders.where('task_id').equals(taskId).toArray() : []
  // Today's instance records, whose moved one-off reminders the Times follow (habit-times D5).
  const records = input.times !== undefined ? await db.habitInstances.where('series_id').equals(taskId).toArray() : []
  const changes = planMakeHabit(task, input, today, reminders, Date.now(), records)
  return changes ? apply([...changes, ...history, ...activityEdits(taskId, input.activityLinks), ...linkChanges(taskId, input.measureLinks ?? [], Date.now())], task.habit ? t('Habit saved') : t('Habit created')) : null
}

/** Take back today's check-in (habits-complete D4) with an Undo offer. */
export async function uncheckToday(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const rows = await lineageRows(seriesId)
  const date = habitCheckDay(series, today, rows)
  if (!date) return null
  const changes = planUncheck(series, rows, date, now)
  return changes ? apply([...changes, ...(await reopenLastInstance(series, today, now))], t('Check-in taken back')) : null
}

/**
 * Taking back a kept habit made of instances (habit-times ruling R10) also reopens the
 * instance completed last (latest completed_at, then latest set time): its record goes, or a
 * moved one turns open and keeps its moved_to. None for any other habit.
 */
async function reopenLastInstance(series: Task, today: string, now: number): Promise<Change[]> {
  const day = await instanceDay(series, today)
  if (!day) return []
  const last = dayInstances(series.id, today, day.times, day.records)
    .filter((i) => i.record && (i.state === 'done' || i.state === 'tiny'))
    .sort((a, b) => (a.record!.completed_at ?? 0) - (b.record!.completed_at ?? 0) || (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
    .at(-1)
  if (!last) return []
  const moved = last.record!.moved_to
  if (!moved) return [{ entity: 'habit_instance', entityId: last.id, patch: { deleted_at: now } }]
  // A moved one turns open at its moved time, and its one-off reminder, quietened by the check-in, is set again (habit-times D5; #42 C9).
  const own = await db.reminders.get(instanceReminderId(last.id))
  return [{ entity: 'habit_instance', entityId: last.id, patch: { outcome: 'open', completed_at: null } },
    ...planMovedReminder(series.id, today, last.id, moved, remindBeforeOf(series, day.reminders), own, now)]
}

/**
 * Skip today (habits-complete D5): the current occurrence skipped as a repeating task's Skip does, with an Undo offer.
 * `failed` marks it failed instead (habit-failed D1): the same move, a day that counts against the habit.
 * For an avoidance habit, writes today's skipped record without moving the series. */
export async function skipToday(seriesId: string, opts: { now?: number; today?: string; failed?: boolean } = {}) {
  const series = await db.tasks.get(seriesId)
  const day = series ? await instanceDay(series, opts.today ?? logicalToday()) : null
  // A habit made of instances: its moved instances' one-off reminders go in the skip's batch (D5).
  const quiet = day ? movedQuiet(day.records, day.reminders, opts.now ?? Date.now()) : []
  if (series && isAvoidHabit(series)) {
    const today = opts.today ?? logicalToday()
    const key = habitCheckDay(series, today, await lineageRows(seriesId))
    return key ? setPastDay(seriesId, key, opts.failed ? 'slipped' : 'skipped', opts.now, today) : null
  }
  return actOnOccurrenceUndoable(seriesId, null, { kind: 'skip', failed: opts.failed }, quiet.length ? { ...opts, also: async () => quiet } : opts)
}
