// Stat write actions (OpenSpec change stats, D1, D2): every write goes through
// mutateMany (the op log) and works offline. Deleting a stat hides it and its
// effects with one Undo; restoring it brings both back.
import { db } from './db'
import { wouldLoop } from './statComposite'
import { applyBatch } from './undo'
import { toProposed } from './bulk'
import { getDeviceId, mutateMany } from './ops'
import { uuid } from './ids'
import { MEASURED_BOUNDS } from './statLevel'
import { t } from './i18n'
import type { Effect, Stat } from './types'

export type StatInput = Pick<Stat, 'title'> & Partial<Pick<Stat, 'activity_id' | 'window_days' | 'confirmation_habit_id' | 'rate_period' | 'measure_id' | 'read' | 'fade' | 'floor' | 'zero' | 'hundred' | 'icon' | 'color' | 'baseline' | 'lasts' | 'band_bad' | 'band_ok' | 'band_good' | 'band_excellent'>>

/** Four band boundaries rising within 0 to 100 (spec: Bands). */
export function bandsInOrder(b: readonly number[]): boolean {
  return b.length === 4 && b.every((x) => Number.isFinite(x) && x >= 0 && x <= 100) && b[0] < b[1] && b[1] < b[2] && b[2] < b[3]
}

function statPatch(input: Partial<StatInput>): Record<string, unknown> {
  const patch: Record<string, unknown> = { ...input }
  if (input.title !== undefined) patch.title = input.title.trim()
  if (input.baseline !== undefined) patch.baseline = Math.min(100, Math.max(0, input.baseline))
  const bands = [input.band_bad, input.band_ok, input.band_good, input.band_excellent]
  // All four bands are checked together; an edit sends only the bands that changed, checked by its form.
  if (bands.every((x) => x !== undefined) && !bandsInOrder(bands as number[])) throw new Error(t('Bands must rise from 0 to 100'))
  return patch
}

/** Kind is chosen only at creation. */
export async function createStat({ kind = 'effort', ...input }: StatInput & { kind?: 'effort' | 'measured' | 'composite' }, now = Date.now()): Promise<string> {
  const id = uuid()
  const [band_bad, band_ok, band_good, band_excellent] = MEASURED_BOUNDS
  const defaults = kind === 'measured' ? { band_bad, band_ok, band_good, band_excellent } : {}
  await mutateMany([{ entity: 'stat', entityId: id, patch: { kind, ...statPatch({ ...defaults, ...input }), position: now, created_at: now, deleted_at: null } }])
  return id
}

/** Edit a stat. Band boundaries are set all four at once, rising, or refused. */
export function updateStat(id: string, input: Partial<StatInput>): Promise<string | null> {
  const patch = statPatch(input)
  return getDeviceId().then(async () => {
    const changes = await toProposed([{ entity: 'stat', entityId: id, patch }])
    const entry = await applyBatch(changes, { source: 'action', label: t('Updated stat') })
    return entry?.id ?? null
  })
}

/** Delete a stat as one undoable batch; returns the undo entry's id for the toast. Its effects do nothing until it is restored. */
export async function deleteStat(s: Pick<Stat, 'id' | 'title'>, now = Date.now()): Promise<string | null> {
  await getDeviceId()
  const entry = await applyBatch(await toProposed([{ entity: 'stat', entityId: s.id, patch: { deleted_at: now } }]), { source: 'action', label: t('Deleted {title}', { title: s.title }) })
  return entry?.id ?? null
}

export type StatSource = { kind: 'activity' | 'habit' | 'task' | 'label' | 'project' | 'measure'; id: string }
export type StatEffectInput = Pick<Effect, 'trigger' | 'amount'> & Partial<Pick<Effect, 'threshold' | 'cap'>>

/** An effect on a stat (D2): its source, trigger, points, and a measure's threshold or a daily cap. */
export async function addStatEffect(statId: string, source: StatSource, input: StatEffectInput, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{
    entity: 'effect', entityId: id,
    patch: {
      source_kind: source.kind, source_id: source.id, target_kind: 'stat', target_id: statId, trigger: input.trigger, amount: input.amount,
      threshold: input.threshold ?? 0, cap: input.cap ?? null, position: now, created_at: now, deleted_at: null,
    },
  }])
  return id
}

export function updateStatEffect(id: string, patch: Partial<StatEffectInput>): Promise<void> {
  return mutateMany([{ entity: 'effect', entityId: id, patch }])
}

export async function addStatHold(statId: string, source: StatSource, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{ entity: 'effect', entityId: id, patch: {
    source_kind: source.kind, source_id: source.id, target_kind: 'stat', target_id: statId,
    holds: true, amount: 0, position: now, created_at: now, deleted_at: null,
  } }])
  return id
}

export async function addStatMember(target: string, member: string, weight: number): Promise<string> {
  const effects = await db.effects.toArray()
  if (wouldLoop(target, member, effects)) throw new Error(t('This would create a loop'))
  if (!Number.isFinite(weight) || weight <= 0) throw new Error(t('Enter a positive weight'))
  const id = uuid()
  const now = Date.now()
  await mutateMany([{ entity: 'effect', entityId: id, patch: {
    source_kind: 'stat', source_id: member, target_kind: 'stat', target_id: target,
    weight, amount: 0, position: now, created_at: now, deleted_at: null,
  } }])
  return id
}

export async function setStatMemberWeight(id: string, weight: number) {
  if (!Number.isFinite(weight) || weight <= 0) throw new Error(t('Enter a positive weight'))
  await mutateMany([{ entity: 'effect', entityId: id, patch: { weight } }])
}

/**
 * Set an effort stat's level by hand on a day (fork change stat-set): an entry the stat's
 * levels read as that day's level, fading back to its baseline from there. One undoable
 * batch; returns the undo entry's id for the toast.
 */
export async function setStatLevel(statId: string, date: string, value: number, now = Date.now()): Promise<string | null> {
  await getDeviceId()
  const patch = { goal_id: '', measure_id: null, stat_id: statId, date, value: Math.min(100, Math.max(0, value)), mode: 'set', note: '', created_at: now, deleted_at: null }
  const entry = await applyBatch(await toProposed([{ entity: 'goal_metric_entry', entityId: uuid(), patch }]), { source: 'action', label: t('Set the level') })
  return entry?.id ?? null
}
