// Undoable batches (OpenSpec change bulk-edit, design D5; first written for the
// in-app assistant, in-app-assistant D2). A batch is applied as ONE mutateMany:
// locally first, queued for sync, offline-capable. Its inverse (previous values;
// the Trash for created entities) and the clock each field got are stored, so it
// can be undone in one step, skipping fields changed again since. The device keeps
// the last 20 batches, from the assistant and from bulk actions alike.
import { captureCheckIns, checkInPeers, linkedChanges, mergedHabitDays, movedServings, reviewedCheckIns, servingIsLive, sharedCheckIns, TASK_CHECK_IN, withdrawActivityDay, withCompletionLock, type CheckInDays } from './activityLinks'
import { ACTIVITY_CHECK_IN } from './habits'
import { activityRestore } from './habitAmounts'
import { db, tableOf, type AssistantUndo } from './db'
import { has } from './shell'
import { withSlotLock } from './slotLock'
import { withProjectDatesLock } from './projectDatesLock'
import { datesOf, storedProblem } from './projectDatesRule'
import { hiddenProblem } from './projectDatesRemote'
import { withTallyLock } from './tallyLock'
import { resettable } from './moduleState'
import { deviceFor, mutateMany, readField, unfoldFieldPatches, type Change } from './ops'
import { holdScheduled, inboxShown, noteMoved } from './inboxHold'
import { defaultReminderChanges } from './defaultReminder'
import { withPersonLinks } from './personLinks'
import { withSectorClears } from './sectorWrites'
import type { ProposedChange } from './assistantTypes'
import type { Entity, HabitTally, Project } from './types'
import { occurrenceId, uuid } from './ids'
import { hlcNow, hlcSeed } from './hlc'
import { logicalToday } from './dates'

export const UNDO_KEEP = 20

const norm = (v: unknown) => (v === undefined ? null : v)

export interface BatchOptions {
  linksPlanned?: boolean
  tallyLocked?: boolean
  source: 'assistant' | 'bulk' | 'action'
  /** What the undo toast says ("3 tasks completed"). */
  label?: string
  /** `assistant` writes with device assistant:<device-id>. */
  origin?: 'assistant'
  /** The caller publishes the phone's reminders itself once its own transaction commits (no native call inside it). */
  publishLater?: boolean
}

// Replace notifications before suspension during the publisher's debounce.
// Undo of a new instance writes only its deletion. The publisher retries failures.
export async function refreshHabitReminders(batch: Change[]) {
  if (!has('reminders')) return
  if (batch.some((c) => c.entity === 'habit_instance' || (c.entity === 'task' && 'skipped' in c.patch))) {
    await import('./shellPublish').then((m) => m.publishReminders()).catch(() => undefined)
  }
}

/** Applies changes as one batch and stores its inverse. Returns the undo entry, or null for nothing. */
export async function applyBatch(changes: ProposedChange[], opts: BatchOptions): Promise<AssistantUndo | null> {
  if (changes.length === 0) return null
  if (opts.linksPlanned || opts.tallyLocked) return commitBatch(changes, opts)
  return withCompletionLock(changes, () => commitBatch(changes, opts))
}

async function commitBatch(changes: ProposedChange[], opts: BatchOptions): Promise<AssistantUndo | null> {
  // A `fields` map becomes one `fields.<id>` entry per value, each with its own clock (custom-fields).
  // Its base (an occurrence record's state before the action) is unfolded the same way, so each value's undo is its own.
  changes = unfoldFieldPatches(changes as Change[]).map((u, i) => ({ ...changes[i], patch: u.patch, ...(changes[i].base ? { base: unfoldBase(changes[i].base!) } : {}) }))
  // Dating a sectored task clears its sector here, so one Undo restores it (time-sectors D2).
  if (!opts.linksPlanned) changes = await linkedChanges(changes)
  changes = await captureCheckIns(changes)
  const checkIns = reviewedCheckIns(changes)
  changes = await withPersonLinks(await withSectorClears(changes))
  const inverse: AssistantUndo['inverse'] = []
  // A field this device cannot decrypt (OpenSpec e2ee): the change is written, but no step is kept.
  let unreadable = false
  for (const c of changes) {
    if (c.create) {
      // A new occurrence record goes back trashed, so no live record makes its date an exception (M5), and
      // marked undone (open and skipped, which no other write leaves in the Trash), so the Trash leaves it
      // out (trash.ts undoneRecord). A re-tick revives it (recordFields).
      const open = c.entity === 'task' && isRecordId(c.entityId, c.patch) && 'completed_at' in c.patch ? { completed_at: null, skipped: true } : {}
      const createdCount = c.entity === 'habit_tally' && typeof c.patch.count === 'number' ? { createdCount: c.patch.count } : {}
      if (!c.patch.deleted_at) inverse.push({ entity: c.entity, entityId: c.entityId, patch: { deleted_at: Date.now(), ...open }, created: true, ...createdCount })
      continue
    }
    const local = (await tableOf(c.entity).get(c.entityId)) as (Record<string, unknown> & { _clock?: Record<string, FieldClock>; _e2ee?: { raw?: Record<string, unknown> } }) | undefined
    if (local?._e2ee?.raw && Object.keys(c.patch).some((f) => local._e2ee!.raw![f] !== undefined)) unreadable = true
    const patch: Record<string, unknown> = {}
    // The clock each field held before this batch overwrote it (#1488 D4), so a later reversal
    // refreshes only the batches this one sat directly on top of.
    const prev: Record<string, FieldClock> = {}
    for (const f of Object.keys(c.patch)) {
      patch[f] = norm((local ? readField(local, f) : undefined) ?? c.base?.[f])
      const ck = local?._clock?.[f]
      if (ck) prev[f] = ck
    }
    // A task stored before task.energy has none: its undo writes '' (none), never null, which the field refuses.
    if (c.entity === 'task' && 'energy' in patch && patch.energy === null) patch.energy = ''
    // Likewise task.sector (time-sectors): a task stored before it has none, which is ''.
    if (c.entity === 'task' && 'sector' in patch && patch.sector === null) patch.sector = ''
    // An open occurrence record the batch edits without finishing it: Undo leaves it once it is done or skipped (undo-series-edits).
    const open = c.entity === 'task' && !!local?.series_id && !local.completed_at && !local.skipped && !('completed_at' in c.patch) && !('skipped' in c.patch)
    inverse.push({ entity: c.entity, entityId: c.entityId, patch, ...(Object.keys(prev).length ? { prev } : {}), ...(open ? { open } : {}) })
  }
  const batch: Change[] = changes.map((c) => ({ entity: c.entity, entityId: c.entityId, patch: { ...c.patch } }))
  // Default reminders join the batch here, so one Undo removes them with the dates
  // (default-reminders D3); mutateMany then finds them in the batch and adds none.
  const switched: ProposedChange[] = []
  for (const d of await defaultReminderChanges(batch)) {
    batch.push(d)
    const local = (await tableOf('reminder').get(d.entityId)) as Record<string, unknown> | undefined
    if (!local || local.deleted_at) {
      inverse.push({ entity: 'reminder', entityId: d.entityId, patch: { deleted_at: Date.now(), offset_minutes: null }, created: true, followUp: true })
    } else {
      inverse.push({ entity: 'reminder', entityId: d.entityId, patch: Object.fromEntries(Object.keys(d.patch).map((f) => [f, norm(readField(local, f))])), followUp: true })
      switched.push({ entity: 'reminder', entityId: d.entityId, patch: d.patch })
    }
  }
  // Scheduled while the Inbox is on screen: held before the write, so the row never leaves (inbox-scheduled-held D2).
  const held = inboxShown() ? await holdScheduled(changes, await deviceFor()) : null
  const creates = opts.source === 'assistant' ? changes.filter((c) => c.create) : undefined
  await mutateMany(batch, { origin: opts.origin, linksPlanned: true, creates })
  if (!opts.publishLater) await refreshHabitReminders(batch)
  if (unreadable) return null
  const clocks: AssistantUndo['clocks'] = []
  for (const c of [...changes, ...switched]) {
    if (c.create && !c.reviewedDays && !(c.entity === 'task' && 'completed_at' in c.patch && isRecordId(c.entityId, c.patch))) continue
    const row = (await tableOf(c.entity).get(c.entityId)) as { _clock?: Record<string, { ts: number; device: string }> } | undefined
    const createdFields = c.reviewedDays ? ['created_at'] : ['completed_at']
    for (const f of c.create ? createdFields : Object.keys(c.patch)) {
      const ck = row?._clock?.[f]
      if (ck) clocks.push({ entity: c.entity, entityId: c.entityId, field: f, ts: ck.ts, device: ck.device })
    }
  }
  // Strictly after the newest batch: two in one millisecond would tie, and a tie broken by
  // the random id lets the cap below drop a newer batch instead of the oldest.
  const newest = await db.assistantUndo.orderBy('created_at').last()
  const entry: AssistantUndo = { id: uuid(), created_at: Math.max(Date.now(), (newest?.created_at ?? 0) + 1), count: changes.length, inverse, clocks, source: opts.source, ...(opts.label ? { label: opts.label } : {}) }
  if (checkIns.size) await rememberCheckIns(entry, checkIns, changes)
  const servings = changes.flatMap((c) => {
    if (c.entity !== 'habit_tally' || !c.reviewedDays) return []
    const days = c.reviewedDays.filter(({ day }) => entry.checkIns?.some((g) => g.day === day)).map((g) => g.day)
    return [{ id: c.entityId, days }]
  })
  if (servings.length) entry.servings = servings
  // A new recorded action clears the redo stack (undo-redo-history D3): the undone
  // batches ahead are dropped, so history stays linear — you cannot redo past a new edit.
  const redone = await db.assistantUndo.filter((e) => !!e.undone_at).primaryKeys()
  if (redone.length > 0) await db.assistantUndo.bulkDelete(redone)
  await db.assistantUndo.put(entry)
  if (held) noteMoved(entry.id, held)
  const all = await db.assistantUndo.orderBy('created_at').reverse().primaryKeys()
  if (all.length > UNDO_KEEP) {
    const expired = all.slice(UNDO_KEEP)
    for (const old of await db.assistantUndo.bulkGet(expired)) {
      if (old?.servings && !old.undone_at) await retainParticipation(old)
    }
    await db.assistantUndo.bulkDelete(expired)
  }
  return entry
}

/** Whether a created task is a series' occurrence record: its id is the one the series and date name (not a copy). */
function isRecordId(id: string, patch: Record<string, unknown>): boolean {
  const { series_id: series, occurrence_date: date } = patch
  return typeof series === 'string' && typeof date === 'string' && id === occurrenceId(series, date)
}

/** A base's `fields` object as one `fields.<id>` entry per value, as unfoldFieldPatches does for the patch. */
function unfoldBase(base: Record<string, unknown>): Record<string, unknown> {
  const fields = base.fields
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return base
  const { fields: _, ...rest } = base
  return { ...rest, ...Object.fromEntries(Object.entries(fields).map(([id, v]) => [`fields.${id}`, v])) }
}

type FieldClock = { ts: number; device: string }
const clockKey = (entity: string, entityId: string, field: string) => `${entity}\u0000${entityId}\u0000${field}`
const stamp = (ck: FieldClock) => `${ck.ts}\u0000${ck.device}`

// A proposal can merge the series move or completion with an unrelated edit.
// Only the dates and check-in state belong to the other contributors.
const checkInFields = new Set(['due', 'start', 'deadline', 'completed_at', 'skipped', 'tiny', 'failed', 'deleted_at'])

function checkInPart<T extends Reversal['inverse'][number]>(src: { inverse: T[]; clocks: Reversal['clocks'] }, ids: ReadonlySet<string>, include: boolean) {
  const keep = (id: string, entity: string, field: string) =>
    (ids.has(id) && (entity !== 'task' || checkInFields.has(field))) === include
  const inverse = src.inverse.flatMap((i) => {
    if (i.direct || !ids.has(i.entityId)) return include ? [] : [i]
    if (i.entity !== 'task') return include ? [i] : []
    const fields = Object.keys(i.patch).filter((f) => keep(i.entityId, i.entity, f))
    if (!fields.length) return []
    const patch = Object.fromEntries(fields.map((f) => [f, i.patch[f]]))
    const prev = Object.fromEntries(Object.entries(i.prev ?? {}).filter(([f]) => fields.includes(f)))
    return [{ ...i, patch, prev }]
  })
  return { inverse, clocks: src.clocks.filter((c) => c.direct ? !include : keep(c.entityId, c.entity, c.field)) }
}

// A later task skips an already checked day. Keep the original inverse on each contributor
// so the last one can restore it even if the first batch falls out of the history.
async function rememberCheckIns(entry: AssistantUndo, days: CheckInDays, changes: ProposedChange[]) {
  const checkIns: NonNullable<AssistantUndo['checkIns']> = []
  for (const [day, { date, ids }] of days) {
    if (ids.length) {
      checkIns.push({ day, date, ids, origin: entry.id })
      // Only dates generated by the check-in belong to the group. A direct
      // override and its generated advance share a clock but not an inverse.
      for (const c of changes) {
        if (c.entity !== 'task' || c.create || (!c.linkedDates && !c.linked) || !ids.includes(c.entityId)) continue
        const shared = entry.inverse.find((i) => i.entityId === c.entityId && i.entity === c.entity && !i.direct)
        if (!shared) continue
        const patch: Record<string, unknown> = {}
        const prev: Record<string, FieldClock> = {}
        for (const field of ['due', 'start', 'deadline']) {
          if (!(field in c.patch)) continue
          const clock = entry.clocks.find((k) => k.entity === c.entity && k.entityId === c.entityId && k.field === field)
          if (!clock) continue
          if (c.linkedDates && field in c.linkedDates) {
            if (JSON.stringify(c.linkedDates[field]) === JSON.stringify(c.patch[field])) continue
            patch[field] = c.linkedDates[field]
            entry.clocks.push({ ...clock, direct: true })
          } else {
            patch[field] = shared.patch[field]
            if (shared.prev?.[field]) prev[field] = shared.prev[field]
            delete shared.patch[field]
            delete shared.prev?.[field]
            clock.direct = true
          }
        }
        if (Object.keys(patch).length) entry.inverse.push({ entity: c.entity, entityId: c.entityId, patch, prev, direct: true })
      }
      continue
    }
    const row = await db.tasks.get(day)
    if (!row) continue
    const peers = await checkInPeers(row, date)
    const peer = peers[0]
    const group = peer?.checkIns?.find((c) => c.day === day)
    if (!peer || !group) continue
    checkIns.push(group)
    const members = new Set(group.ids)
    const shared = checkInPart(peer, members, true)
    // This batch did not generate the check-in. Its own edits must be
    // reversible even if another contributor still needs the same field.
    for (const i of entry.inverse) if (i.entity === 'task' && members.has(i.entityId)) i.direct = true
    for (const c of entry.clocks) if (c.entity === 'task' && members.has(c.entityId)) c.direct = true
    for (const i of shared.inverse) {
      if (i.entity !== 'task') continue
      const own = entry.inverse.find((d) => d.direct && d.entityId === i.entityId)
      if (!own) continue
      for (const f of Object.keys(i.patch)) {
        if (!(f in own.patch)) continue
        const generated = shared.clocks.find((c) => c.entityId === i.entityId && c.field === f)
        // Follow earlier reschedules back to the advance. An unrecorded
        // clock breaks the chain: only restore that intervening edit.
        let previous = own.prev?.[f]
        const seen = new Set<string>()
        while (generated && previous && stamp(previous) !== stamp(generated) && !seen.has(stamp(previous))) {
          const key = stamp(previous)
          seen.add(key)
          const owner = peers.find((p) => p.clocks.some((c) => c.direct && c.entityId === i.entityId && c.field === f && stamp(c) === key))
          previous = owner?.inverse.find((d) => d.direct && d.entityId === i.entityId && f in d.patch)?.prev?.[f]
        }
        if (!generated || !previous || stamp(previous) !== stamp(generated)) {
          delete i.patch[f]
          delete i.prev?.[f]
          shared.clocks = shared.clocks.filter((c) => c !== generated)
        }
      }
    }
    entry.inverse.push(...shared.inverse.filter((i) => Object.keys(i.patch).length))
    entry.clocks.push(...shared.clocks)
  }
  if (checkIns.length) entry.checkIns = checkIns
}

// If a later contributor still owns the field, Undo skips this write. Its
// successor must now restore the value from before the skipped contributor.
function bypassSkippedEdits(acting: AssistantUndo, peer: AssistantUndo, back: Reversal) {
  if (acting.undone_at || peer.undone_at || !acting.checkIns || !peer.checkIns) return false
  let changed = false
  for (const edit of acting.inverse) {
    if (!edit.direct || !acting.checkIns.some((g) => g.ids.includes(edit.entityId) &&
      peer.checkIns?.some((p) => p.origin === g.origin && p.day === g.day))) continue
    for (const [field, value] of Object.entries(edit.patch)) {
      if (back.clocks.some((c) => c.direct && c.entityId === edit.entityId && c.field === field)) continue
      const clock = acting.clocks.find((c) => c.direct && c.entityId === edit.entityId && c.field === field)
      const next = peer.inverse.find((i) => i.direct && i.entityId === edit.entityId && field in i.patch)
      if (!clock || !next?.prev?.[field] || stamp(next.prev[field]) !== stamp(clock)) continue
      next.patch[field] = value
      if (edit.prev?.[field]) next.prev[field] = edit.prev[field]
      else delete next.prev[field]
      changed = true
    }
  }
  return changed
}

// Any contributor can be redone first. The last Undo supplies the day's Redo to
// its peers; the first Redo consumes it for all of them and refreshes their Undo.
function shareCheckInReversal(acting: AssistantUndo, peer: AssistantUndo, back: Reversal) {
  if (!peer.undone_at || !peer.redo || !peer.checkIns) return false
  let changed = false
  for (const group of acting.checkIns ?? []) {
    if (!peer.checkIns.some((c) => c.day === group.day && c.origin === group.origin)) continue
    const ids = new Set(group.ids)
    const { inverse, clocks } = checkInPart(back, ids, true)
    if (!inverse.length) continue
    changed = true
    if (acting.undone_at) {
      peer.clocks = mergeClocks(peer.clocks, clocks)
      peer.redo = checkInPart(peer.redo, ids, false)
    } else {
      peer.redo.inverse.push(...inverse)
      peer.redo.clocks.push(...clocks)
    }
  }
  return changed
}

/**
 * After a reversal rewrote `batch`'s fields with new clocks, point every other batch that
 * sat directly on top of what this reversal overwrote at the new clock, so the next reversal
 * of it recognises the field as ours rather than as "changed again since" (#1488, D4). The
 * test is exact: an other batch is refreshed only when its recorded clock equals this
 * reversal's pre-batch clock for the field (`actingPrev` — the clock it overwrote). A field
 * a hand edit or another device changed in between has a different clock, so the chain is
 * broken and the batch is left to skip. A batch on the undo stack expects its field through
 * `clocks` (what undo checks); one on the redo stack through `redo.clocks`. A batch whose
 * recorded clock matches neither (a foreign edit broke its chain, or it predates this fix)
 * is never refreshed and is left to skip.
 */
async function refreshUndoClocks(acting: AssistantUndo, batch: Change[], canMatch: Map<string, Set<string>>, back: Reversal): Promise<void> {
  const fresh = new Map<string, FieldClock>()
  for (const c of batch) {
    const row = (await tableOf(c.entity).get(c.entityId)) as { _clock?: Record<string, FieldClock> } | undefined
    for (const f of Object.keys(c.patch)) {
      const ck = row?._clock?.[f]
      if (ck) fresh.set(clockKey(c.entity, c.entityId, f), ck)
    }
  }
  if (fresh.size === 0) return
  for (const e of await db.assistantUndo.filter((x) => x.id !== acting.id).toArray()) {
    let changed = shareCheckInReversal(acting, e, back)
    const rebased = bypassSkippedEdits(acting, e, back)
    const list = e.undone_at ? e.redo?.clocks : e.clocks
    if (!list) continue
    for (const clk of list) {
      const key = clockKey(clk.entity, clk.entityId, clk.field)
      const nk = fresh.get(key)
      if (nk && canMatch.get(key)?.has(stamp(clk)) && (clk.ts !== nk.ts || clk.device !== nk.device)) {
        clk.ts = nk.ts
        clk.device = nk.device
        changed = true
      }
    }
    if (changed || rebased) await db.assistantUndo.update(e.id, e.undone_at ? { redo: e.redo, clocks: e.clocks }
      : { clocks: e.clocks, ...(rebased ? { inverse: e.inverse } : {}) })
  }
}

export interface UndoResult {
  restored: number
  /** Titles of items whose field was changed again after the batch. */
  skipped: string[]
  /** The batch this step reversed, when it reversed one. */
  id?: string
  /** What that batch did ("3 tasks completed"), when it recorded it: the feedback names it. */
  label?: string
}

/** How an undo or redo picks its batch. */
export interface StepOptions {
  /** The day a reopened planned check-in is checked against (tests); the logical today by default. */
  today?: string
  /**
   * Keyboard and palette steps (#1488): `id` is the stack's top as the caller last read it
   * from a live query, which lags a fast second press. When an earlier step already reversed
   * that batch, take the top as it stands when this step runs, so the second press reverses
   * the next batch instead of nothing. The toast's own button names its exact batch and
   * leaves this off.
   */
  latest?: boolean
}

const named = (e: AssistantUndo) => ({ id: e.id, ...(e.label ? { label: e.label } : {}) })

// The undo and redo stacks (OpenSpec change undo-redo-history, #1488): the batch log read as
// two stacks. lib/undoHistory.ts follows their tops live; the steps below re-read them when
// they run, so a fast second press is not fooled by a live query that has not caught up.

/** One step of history, named for a control or the feedback ("Undo: complete 3 tasks"). */
export interface UndoStep {
  id: string
  /** What the action was ("3 tasks completed"), when the batch recorded one. */
  label?: string
  /** How many changes the batch made. */
  count: number
}

const stepOf = (e: AssistantUndo): UndoStep => ({ ...named(e), count: e.count })

/** The batch the next Undo reverses: the most recent one not yet undone, or null. */
export function topUndo(entries: readonly AssistantUndo[]): UndoStep | null {
  let top: AssistantUndo | undefined
  for (const e of entries) if (!e.undone_at && (!top || e.created_at > top.created_at)) top = e
  return top ? stepOf(top) : null
}

/** The batch the next Redo re-applies: the one undone most recently, or null. */
export function topRedo(entries: readonly AssistantUndo[]): UndoStep | null {
  let top: AssistantUndo | undefined
  for (const e of entries) {
    // A batch undone before this feature shipped has no redo payload and cannot be redone.
    if (e.undone_at == null || !e.redo) continue
    if (!top || e.undone_at > top.undone_at!) top = e
  }
  return top ? stepOf(top) : null
}

/** How many tasks an Undo would touch (the list reflows only up to a cap, motion-v2 D4). */
export async function undoTaskCount(id: string): Promise<number> {
  const entry = await db.assistantUndo.get(id)
  return new Set(entry?.inverse.filter((i) => i.entity === 'task').map((i) => i.entityId)).size
}

/** One direction to replay: the values to write and the clock each field must still hold. */
interface Reversal {
  inverse: AssistantUndo['inverse']
  clocks: AssistantUndo['clocks']
}

/** A shared advance must not give a skipped direct edit ownership of the same field. */
function mergeClocks(base: AssistantUndo['clocks'], fresh: AssistantUndo['clocks']): AssistantUndo['clocks'] {
  const key = (c: AssistantUndo['clocks'][number]) => `${!!c.direct}:${clockKey(c.entity, c.entityId, c.field)}`
  const by = new Map(fresh.map((c) => [key(c), c]))
  return base.map((c) => {
    const n = by.get(key(c))
    return n ? { ...c, ts: n.ts, device: n.device } : c
  })
}

type Participation = { id: string; clock: string; days: { day: string; origin: string }[] }

// Keep only the decision for each live serving, never the expired reversal.
async function retainParticipation(entry: AssistantUndo) {
  for (const serving of entry.servings ?? []) {
    const row = await db.habitTallies.get(serving.id)
    const clock = row?._clock.created_at
    if (!row?.date || !clock || !await servingIsLive(row) || !entry.clocks.some((c) => c.entity === 'habit_tally' &&
      c.entityId === serving.id && c.field === 'created_at' && stamp(c) === stamp(clock))) continue
    const days = (entry.checkIns ?? []).filter((g) => serving.days.includes(g.day)).map(({ day, origin }) => ({ day, origin }))
    const value: Participation = { id: serving.id, clock: stamp(clock), days }
    await db.meta.put({ key: `participation:${row.date}:${row.id}`, value })
  }
}

// Recorded participation takes precedence over today's links. Only untracked
// servings (e.g. another device's) need the live-link fallback.
async function recordedShares(entry: AssistantUndo, shared: Set<string>, tracked: Set<string>, dates: Set<string>) {
  for (const date of dates) {
    const records = await db.meta.where('key').startsWith(`participation:${date}:`).toArray()
    for (const { key, value } of records) {
      const { id, clock, days } = value as Participation
      const row = await db.habitTallies.get(id)
      if (!row?._clock.created_at || stamp(row._clock.created_at) !== clock || !await servingIsLive(row)) {
        await db.meta.delete(key)
        continue
      }
      tracked.add(id)
      for (const group of entry.checkIns ?? []) {
        if (days.some((d) => d.day === group.day && d.origin === group.origin)) {
          for (const member of group.ids) shared.add(member)
        }
      }
    }
  }
  const peers = await db.assistantUndo.filter((e) => e.id !== entry.id && !e.undone_at && !!e.servings).toArray()
  const owners = peers.flatMap((peer) => peer.servings!.map((serving) => ({ peer, serving })))
  const rows = await db.habitTallies.bulkGet(owners.map(({ serving }) => serving.id))
  for (const [i, { peer, serving }] of owners.entries()) {
    const row = rows[i]
    const clock = row?._clock.created_at
    if (!row || !clock || !await servingIsLive(row) || !peer.clocks.some((c) => c.entity === 'habit_tally' && c.entityId === serving.id &&
      c.field === 'created_at' && stamp(c) === stamp(clock))) continue
    tracked.add(serving.id)
    for (const group of entry.checkIns ?? []) {
      if (!serving.days.includes(group.day) || !peer.checkIns?.some((g) => g.day === group.day && g.origin === group.origin)) continue
      for (const id of group.ids) shared.add(id)
    }
  }
}

function stampLogReversal(id: string, patch: Record<string, unknown>, tallies: (HabitTally | undefined)[]) {
  if ('count' in patch && 'log_revision' in patch && !('deleted_at' in patch)) {
    patch.log_revision = hlcNow()
    return
  }
  if (!('deleted_at' in patch)) return
  const row = tallies.find((t) => t?.id === id)
  if (!row) return
  // A move's restored side wins over delayed versions. A standalone removal
  // also owns the origin, but the discarded side of a move never does.
  const origin = row.log_origin || id
  const moved = tallies.some((t) => t && t.id !== id && (t.log_origin || t.id) === origin && t.series_id === row.series_id)
  if (moved ? patch.deleted_at === null : 'log_revision' in patch || row.device.includes(':log:') || /^(?:task|habit|moved):/.test(row.device)) {
    patch.log_revision = hlcNow()
  }
}

/**
 * Writes one direction of a batch as one new batch (undo from the batch's own
 * `inverse`/`clocks`, redo from its stored `redo`): a field whose clock is no longer the
 * recorded one is kept and named as skipped, the rest are written locally first so it
 * works offline. Returns what it restored, the skipped titles, and the opposite direction
 * (the values it overwrote and the clock each field got) to store for the next reversal.
 * A created entity's undo trashes it; redoing that write restores it, as a plain write.
 */
async function reverse(entry: AssistantUndo, src: Reversal): Promise<{ restored: number; skipped: string[]; back: NonNullable<AssistantUndo['redo']> }> {
  let batch: Change[] = []
  let back: NonNullable<AssistantUndo['redo']>['inverse'] = []
  const skipped: string[] = []
  let followUps = 0
  // The clocks a field may still hold for another batch to be refreshed (#1488 D4): this
  // direction's own pre-batch clock (a batch it sat directly on top of) and the clock it
  // overwrites (a batch that owns the current value). A hand edit or another device's clock
  // in between matches neither, so that batch is left to skip.
  const canMatch = new Map<string, Set<string>>()
  const allow = (entity: string, entityId: string, field: string, ck?: FieldClock) => {
    if (!ck) return
    const k = clockKey(entity, entityId, field)
    let set = canMatch.get(k)
    if (!set) { set = new Set(); canMatch.set(k, set) }
    set.add(stamp(ck))
  }
  const sharedDays = new Set<string>()
  // The clock each reverted field held when it was checked: checked again where the reversal is written.
  const checked = new Map<string, string>()
  const logs = src.inverse.filter((i) => i.entity === 'habit_tally')
  const tallies = logs.length ? await db.habitTallies.bulkGet(logs.map((i) => i.entityId)) : []
  // Only additions own a contribution. A correction changes its count and undoes normally.
  const removed = new Set(logs.filter((i) => i.created).map((i) => i.entityId))
  for (const [i, inv] of logs.entries()) {
    const t = tallies[i]
    if (!inv.created || !t?.date || !t.device.startsWith(ACTIVITY_CHECK_IN)) continue
    const corrected = t.count !== inv.createdCount
    if (corrected) {
      sharedDays.add(t.id)
      skipped.push((await db.tasks.get(t.series_id))?.title ?? 'a log')
    }
    const contributions = await db.habitTallies.where('series_id').equals(t.series_id).filter((p) =>
      p.date === t.date && p.device.startsWith(ACTIVITY_CHECK_IN)).toArray()
    const day = occurrenceId(t.series_id, t.date)
    if (!corrected && !contributions.some((p) => !p.deleted_at && p.count > 0 && !removed.has(p.id))) {
      const record = await db.tasks.get(day)
      if (!record?._clock.completed_at || src.clocks.some((c) => c.entityId === day && c.field === 'completed_at' && stamp(c) === stamp(record._clock.completed_at))) continue
      // The last support can outlive the original writer, including after a sync repair.
      const clear = await withdrawActivityDay(t.series_id, record, contributions)
      // A later completion owns the advance too, even if its dates did not change.
      src = checkInPart(src, new Set([day, t.series_id]), false)
      for (const change of clear) {
        const row = await db.tasks.get(change.entityId)
        src.inverse.push(change)
        for (const field of Object.keys(change.patch)) {
          const ck = row?._clock[field]
          if (ck) src.clocks.push({ entity: 'task', entityId: change.entityId, field, ...ck })
        }
      }
      continue
    }
    sharedDays.add(t.series_id)
    sharedDays.add(day)
  }
  const reversing = new Set(tallies.flatMap((t) => t?.device.startsWith('task:') ? [t.id] : []))
  const tracked = new Set(reversing)
  if (reversing.size) await recordedShares(entry, sharedDays, tracked, new Set(tallies.flatMap((t) => t?.date ? [t.date] : [])))
  // Binary and timed habits have no progress tally. Start from the task's serving instead.
  for (const t of tallies) {
    if (!t?.date || !reversing.has(t.id)) continue
    for (const habit of await sharedCheckIns(t.series_id, t.date, tracked)) {
      sharedDays.add(habit)
      sharedDays.add(occurrenceId(habit, t.date))
    }
  }
  // A log that created its day's tally, which no longer holds the count it wrote, sits under
  // a later log of the day (still standing, or redone): the whole log is kept, its check-in
  // and series changes with the tally, and named as skipped (PR #80 review).
  for (const [i, inv] of logs.entries()) {
    const tally = tallies[i]
    if (sharedDays.has(inv.entityId)) continue
    if (tally?.device === TASK_CHECK_IN && tally.date && sharedDays.has(occurrenceId(tally.series_id, tally.date))) {
      sharedDays.add(tally.id)
      continue
    }
    if (typeof inv.createdCount === 'number' && tally && !tally.deleted_at && tally.count !== inv.createdCount) {
      return { restored: 0, skipped: [(await db.tasks.get(tally.series_id))?.title ?? 'a log'], back: { inverse: [], clocks: [] } }
    }
  }
  const remaining = sharedDays.size ? checkInPart(src, sharedDays, false) : src
  for (const inv of remaining.inverse) if (inv.prev) for (const [f, ck] of Object.entries(inv.prev)) allow(inv.entity, inv.entityId, f, ck)
  for (const c of remaining.clocks) allow(c.entity, c.entityId, c.field, c)
  for (const inv of remaining.inverse) {
    const row = (await tableOf(inv.entity as Entity).get(inv.entityId)) as (Record<string, unknown> & { _clock?: Record<string, { ts: number; device: string }> }) | undefined
    if (inv.entity === 'habit_instance' && row && sharedDays.has(occurrenceId(String(row.series_id), String(row.date)))) continue
    // Two devices can create the same occurrence, serving and check-in.
    // Never trash or revive any of them over another completion.
    let source: string | undefined
    if (inv.entity === 'habit_tally' && typeof row?.device === 'string') {
      source = /^(?:task|check-in):(.+)$/.exec(row.device)?.[1]
      const fill = row.device === TASK_CHECK_IN
      if ((row.device.startsWith('habit:') || fill) && typeof row.date === 'string') {
        const series = fill ? String(row.series_id) : row.device.slice('habit:'.length)
        const day = occurrenceId(series, row.date)
        // The final day completes the series itself instead of creating an occurrence.
        source = src.clocks.some((c) => c.entity === 'task' && c.entityId === day && c.field === 'completed_at') ? day : series
      }
    } else if (inv.entity === 'task' && 'completed_at' in inv.patch && 'deleted_at' in inv.patch && row && isRecordId(inv.entityId, row)) {
      source = inv.entityId
    }
    if (source) {
      const applied = src.clocks.find((c) => c.entity === 'task' && c.entityId === source && c.field === 'completed_at')
      if (applied) {
        const current = inv.entity === 'task' ? row?._clock?.completed_at : (await db.tasks.get(source))?._clock.completed_at
        if (!current || stamp(current) !== stamp(applied)) {
          if (inv.entity === 'task') skipped.push(String(row?.title ?? 'a task'))
          continue
        }
        if (inv.entity === 'habit_tally' && row?.deleted_at && typeof row.date === 'string' &&
          typeof row.device === 'string' && /^(task|habit):/.test(row.device) && (inv.created || inv.patch.deleted_at)) {
          for (const moved of await movedServings(String(row.series_id), row.date, row.device)) {
            batch.push({ entity: 'habit_tally', entityId: moved.id, patch: { deleted_at: Date.now() } })
            back.push({ entity: 'habit_tally', entityId: moved.id, patch: { deleted_at: null } })
          }
          continue
        }
      }
    }
    const patch: Record<string, unknown> = {}
    const now: Record<string, unknown> = {}
    let skippedHere = false
    if (inv.created) {
      // Created by the batch: undo moves it to the Trash (restorable); redoing that write
      // restores it. A default reminder also loses its offset (default-reminders D4).
      if (row && !row.deleted_at) {
        Object.assign(patch, inv.patch, { deleted_at: Date.now() })
        for (const f of Object.keys(patch)) now[f] = norm(readField(row, f))
      }
    } else if (inv.open && row && (row.completed_at || row.skipped)) {
      skippedHere = true
    } else {
      // An entry a completion stopped runs again only while its person runs no other one
      // (time-tracking "One running entry per user"): otherwise it stays closed at the completion.
      const keepStopped = inv.entity === 'time_entry' && inv.patch.ended_at === null && !!row && await runsAnother(row)
      for (const [f, v] of Object.entries(inv.patch)) {
        if (keepStopped && f === 'ended_at') continue
        const other = inv.entity === 'task' && entry.checkIns && remaining.inverse.find((i) =>
          i.entityId === inv.entityId && i.entity === inv.entity && !!i.direct !== !!inv.direct && f in i.patch)
        const applied = remaining.clocks.find((c) => c.entityId === inv.entityId && c.entity === inv.entity && c.field === f && (!other || c.direct))
        const ck = row?._clock?.[f]
        if (!row || !applied || !ck || ck.ts !== applied.ts || ck.device !== applied.device) {
          skippedHere = true
          continue
        }
        checked.set(clockKey(inv.entity, inv.entityId, f), stamp(ck))
        // Undo the direct edit before the advance; Redo in reverse order.
        // Keep both steps for peers, but write only the final value.
        if (other && !!inv.direct === !!entry.undone_at) {
          now[f] = other.patch[f]
          patch[f] = v
        } else {
          now[f] = norm(readField(row, f))
          if (!other) patch[f] = v
        }
      }
    }
    if (skippedHere && inv.entity !== 'review' && !inv.followUp) skipped.push(String(row?.title ?? row?.name ?? `a ${inv.entity}`))
    if (Object.keys(patch).length) batch.push({ entity: inv.entity as Entity, entityId: inv.entityId, patch })
    if (Object.keys(now).length) {
      back.push({ entity: inv.entity, entityId: inv.entityId, patch: now, ...(inv.direct ? { direct: true } : {}), ...(inv.followUp ? { followUp: true } : {}), ...(inv.open ? { open: true } : {}) })
    }
    if (inv.followUp && Object.keys(patch).length) followUps++
  }
  const assistant = (entry.source ?? 'assistant') === 'assistant'
  const clocks: AssistantUndo['clocks'] = []
  // A reversal puts back earlier values: no default reminder (default-reminders D6).
  if (batch.length) {
    // Recompute the shared day in both directions, not from a stale inverse that
    // could restore an unlinked serving or overwrite another device's progress.
    const progress = batch.filter((c) => c.entity === 'habit_tally' || c.entity === 'habit_instance')
    if (progress.length) {
      const stale = new Set<string>()
      const corrections = await mergedHabitDays(progress, { batch, stale })
      if (stale.size) {
        batch = checkInPart({ inverse: batch, clocks }, stale, false).inverse
        back = checkInPart({ inverse: back, clocks }, stale, false).inverse
      }
      batch.push(...corrections)
    }
    // Redo writes a new completion clock, even when it only revives the tally.
    if (entry.undone_at) for (const t of tallies) {
      if (!t?.date || !t.device.startsWith(ACTIVITY_CHECK_IN)) continue
      const day = occurrenceId(t.series_id, t.date)
      const revive = batch.find((c) => c.entity === 'habit_tally' && c.entityId === t.id && c.patch.deleted_at === null)
      if (!revive || !batch.some((c) => c.entity === 'task' && c.entityId === day && c.patch.completed_at)) continue
      const [series, record] = await db.tasks.bulkGet([t.series_id, day])
      if (series) revive.patch.activity_restore = activityRestore(series, record, batch)
    }
    // Dates put back keep the rule against relatives only the server holds: asked before the transaction, which no network call may sit in (PR 166 review).
    batch = await keepDatesRule(batch, back, skipped, hiddenProblem)
    // Checked again in the transaction that writes it: a field a sync changed since its check (a newer
    // note, a newer order) keeps that value, and is named as skipped.
    const fresh = new Map<string, FieldClock>()
    batch = await db.transaction('rw', db.tables, async () => {
      const kept: Change[] = []
      for (const c of batch) {
        const row = (await tableOf(c.entity).get(c.entityId)) as (Record<string, unknown> & { _clock?: Record<string, FieldClock> }) | undefined
        const moved = Object.keys(c.patch).filter((f) => {
          const was = checked.get(clockKey(c.entity, c.entityId, f))
          const ck = row?._clock?.[f]
          return was !== undefined && (!ck || stamp(ck) !== was)
        })
        if (moved.length) {
          skipped.push(String(row?.title ?? row?.name ?? `a ${c.entity}`))
          // Every entry of the row (a direct edit and its advance can both hold the field).
          for (const b of back) if (b.entity === c.entity && b.entityId === c.entityId) b.patch = Object.fromEntries(Object.entries(b.patch).filter(([f]) => !moved.includes(f)))
        }
        const patch = Object.fromEntries(Object.entries(c.patch).filter(([f]) => !moved.includes(f)))
        // Stamped after what it reverts, whatever this tab's clock has seen (another tab's clock ahead).
        for (const f of Object.keys(patch)) hlcSeed(row?._clock?.[f]?.ts ?? 0)
        if (c.entity === 'habit_tally') stampLogReversal(c.entityId, patch, tallies)
        if (Object.keys(patch).length) kept.push({ ...c, patch })
      }
      // And against what is stored now, in the transaction that writes it, so a sync cannot change a relative between check and write.
      kept.splice(0, kept.length, ...await keepDatesRuleAhead(kept, back, skipped))
      if (kept.length) await mutateMany(kept, assistant ? { origin: 'assistant', restore: true } : { restore: true })
      back = back.filter((b) => Object.keys(b.patch).length > 0)
      // The clocks this reversal wrote, read before the transaction ends: a sync just after it is never
      // taken for this reversal's own (Redo skips it instead).
      for (const c of back) {
        const r = (await tableOf(c.entity as Entity).get(c.entityId)) as { _clock?: Record<string, FieldClock> } | undefined
        for (const f of Object.keys(c.patch)) {
          const ck = r?._clock?.[f]
          if (!ck) continue
          clocks.push({ entity: c.entity, entityId: c.entityId, field: f, ts: ck.ts, device: ck.device, ...(c.direct ? { direct: true } : {}) })
          fresh.set(clockKey(c.entity, c.entityId, f), ck)
        }
      }
      return kept
    })
    // Published after the write commits.
    await refreshHabitReminders(batch)
    // The opposite direction, stored for the next reversal, expects each field at the clock
    // this reversal just set: that is its pre-batch clock.
    for (const b of back) {
      const prev: Record<string, FieldClock> = {}
      for (const f of Object.keys(b.patch)) { const ck = fresh.get(clockKey(b.entity, b.entityId, f)); if (ck) prev[f] = ck }
      if (Object.keys(prev).length) b.prev = prev
    }
    // D4 (#1488): this reversal rewrote these fields with new clocks. Refresh every other
    // batch that sat directly on top of what it overwrote (its recorded clock equals this
    // reversal's pre-batch clock), so undoing our earlier change is still recognised as ours;
    // a hand edit or another device's change in between broke the chain and is left to skip.
    await refreshUndoClocks(entry, batch, canMatch, { inverse: back, clocks })
  }
  // The review row in a Close/Reopen the day batch is bookkeeping, not an item the person changed.
  return { restored: batch.filter((c) => c.entity !== 'review').length - followUps, skipped, back: { inverse: back, clocks } }
}

/** Whether the person of a time entry has another entry running now. */
async function runsAnother(entry: Record<string, unknown>): Promise<boolean> {
  const others = await db.timeEntries.where('user_id').equals(String(entry.user_id)).filter((e) => e.id !== entry.id && !e.deleted_at && e.ended_at === null).count()
  return others > 0
}

// Undo and redo run one at a time (#1488): a rapid second press (Ctrl+Z twice) must wait
// for the first to record its result, or it reads the stale live query, reverses the same
// batch again as a no-op and overwrites the real redo payload with an empty one.
let chain: Promise<unknown> = Promise.resolve()
function serialize<T>(fn: () => Promise<T>): Promise<T> {
  // A reversal may write a tally: it takes the tally lock too, so a log in between
  // cannot write back a count read before it (PR #80 review). It may write a slot's list:
  // it takes the slot lock first, so an add that read the list cannot write it back over
  // the reversal (fork: slot-dialog). Logs and slot edits never wait on this queue, and no
  // slot edit takes the tally lock, so the locks are always taken in this order: slot, tally.
  // It may write a project's dates: it takes the project-dates lock last, so a save cannot pass the
  // rule between this reversal's check and its write (PR 159 review). A save takes no other lock.
  const locked = () => withSlotLock(() => withTallyLock(() => withProjectDatesLock(fn)))
  const run = chain.then(locked, locked)
  chain = run.catch(() => undefined)
  return run
}
// A fresh import has nothing queued; tests start each case from that (improvement plan T1).
resettable('undo', () => {
  chain = Promise.resolve()
})

// A project's placing fields (project-dates, project-sectors): an undo or redo of them is checked against the rule.
const DATE_FIELDS = ['start_date', 'deadline', 'sector']

/**
 * keepDatesRule against the graph the batch will leave, again until nothing more is refused: a refused
 * change leaves the graph the others were checked against (PR 166 review).
 */
async function keepDatesRuleAhead(batch: Change[], back: NonNullable<AssistantUndo['redo']>['inverse'], skipped: string[]): Promise<Change[]> {
  let kept = batch
  for (let before = -1; before !== skipped.length;) {
    before = skipped.length
    const ahead = projectsAhead(kept)
    kept = await keepDatesRule(kept, back, skipped, (id, dates) => storedProblem(id, dates, ahead), true)
  }
  return kept
}

/** The project fields a batch is about to write, by project: the graph a reversal's dates are checked against. */
function projectsAhead(batch: readonly Change[]): Map<string, Partial<Project>> {
  const out = new Map<string, Partial<Project>>()
  for (const c of batch) if (c.entity === 'project') out.set(c.entityId, { ...out.get(c.entityId), ...(c.patch as Partial<Project>) })
  return out
}

/**
 * The batch without the changes `problem` refuses: a reversal that would break the dates rule is skipped
 * and named. With `moves`, a revival and a restored parent are checked too (the row put back under its old parent, whose
 * dates may have changed since: PR 166 review) and skipped with the dates; without it (the server's check,
 * which knows only the stored parent) a change that moves the project is left to the local check.
 */
async function keepDatesRule(batch: Change[], back: NonNullable<AssistantUndo['redo']>['inverse'], skipped: string[],
  problem: (id: string, dates: ReturnType<typeof datesOf>) => Promise<string | null>, moves = false): Promise<Change[]> {
  // A revival (deleted_at back to null) keeps the row's dates, which must still fit (PR 166 review).
  const fields = moves ? [...DATE_FIELDS, 'parent_id', 'deleted_at'] : DATE_FIELDS
  const kept: Change[] = []
  for (const c of batch) {
    const checked = DATE_FIELDS.some((f) => f in c.patch) || (moves && ('parent_id' in c.patch || c.patch.deleted_at === null))
    if (c.entity !== 'project' || !checked || (!moves && 'parent_id' in c.patch)) { kept.push(c); continue }
    const row = await db.projects.get(c.entityId)
    const dates = datesOf({ ...row, ...c.patch } as { start_date?: string | null; deadline?: string | null; sector?: string })
    if (!row || !(await problem(c.entityId, dates))) { kept.push(c); continue }
    skipped.push(row.name)
    for (const b of back) if (b.entity === 'project' && b.entityId === c.entityId) b.patch = Object.fromEntries(Object.entries(b.patch).filter(([f]) => !fields.includes(f)))
    const patch = Object.fromEntries(Object.entries(c.patch).filter(([f]) => !fields.includes(f)))
    if (Object.keys(patch).length) kept.push({ ...c, patch })
  }
  return kept
}

/**
 * Undoes one batch as one new batch: previous values come back, created entities go to
 * the Trash. A field changed again since (its clock is no longer the batch's) keeps the
 * newer value and is named as skipped. The forward values and their new clocks are stored
 * so the batch can be redone.
 */
export function undoBatch(id: string, opts: StepOptions = {}): Promise<UndoResult> {
  return serialize(async () => {
    let entry = await db.assistantUndo.get(id)
    if ((!entry || entry.undone_at) && opts.latest) {
      const top = topUndo(await db.assistantUndo.toArray())
      entry = top ? await db.assistantUndo.get(top.id) : undefined
    }
    if (!entry || entry.undone_at) return { restored: 0, skipped: [] }
    const r = await reverse(entry, { inverse: entry.inverse, clocks: entry.clocks })
    // A planned check-in this reopened may have used up its habit, which repair then completed
    // after the batch: the habit reopens too (PR 193 review). Redo completes the check-in again,
    // and repair the habit.
    const { revivals } = await import('./planRevive')
    // Only what this Undo actually took back: r.back holds the restored fields' forward values.
    const revive = await revivals(r.back.inverse, entry.created_at, opts.today ?? logicalToday())
    if (revive.length) await mutateMany(revive)
    await db.assistantUndo.update(entry.id, { undone_at: Date.now(), redo: r.back })
    return { restored: r.restored, skipped: r.skipped, ...named(entry) }
  })
}

/**
 * Redoes an undone batch: re-applies exactly what the undo reverted, skipping a field
 * changed again since the undo. Its clocks become the batch's recorded clocks, so a later
 * undo of it is recognised as ours.
 */
export function redoBatch(id: string, opts: StepOptions = {}): Promise<UndoResult> {
  return serialize(async () => {
    let entry = await db.assistantUndo.get(id)
    if ((!entry || !entry.undone_at || !entry.redo) && opts.latest) {
      const top = topRedo(await db.assistantUndo.toArray())
      entry = top ? await db.assistantUndo.get(top.id) : undefined
    }
    if (!entry || !entry.undone_at || !entry.redo) return { restored: 0, skipped: [] }
    const r = await reverse(entry, entry.redo)
    // Only direct edits actually replayed still belong to this batch. A skipped
    // reschedule must neither claim nor block the shared advance on the next Undo.
    const clocks = mergeClocks(entry.clocks, r.back.clocks)
    const update: Partial<AssistantUndo> = { undone_at: undefined, clocks }
    if (entry.inverse.some((i) => i.direct)) {
      update.inverse = entry.inverse.filter((i) => !i.direct).concat(r.back.inverse.filter((i) => i.direct))
      update.clocks = clocks.filter((c) => !c.direct).concat(r.back.clocks.filter((c) => c.direct))
    }
    await db.assistantUndo.update(entry.id, update)
    return { restored: r.restored, skipped: r.skipped, ...named(entry) }
  })
}
