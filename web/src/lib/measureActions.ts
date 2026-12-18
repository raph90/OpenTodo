// Measure write actions (OpenSpec change measures): every write goes through
// mutateMany (the op log) and works offline. Deleting a measure hides it and its
// readings with one Undo (spec: Measures); readings are goal_metric_entry rows (D1).
import { applyBatch } from './undo'
import { toProposed } from './bulk'
import { getDeviceId, mutate, mutateMany } from './ops'
import { uuid } from './ids'
import { t } from './i18n'
import type { Measure, GoalMetricEntry } from './types'

export type MeasureInput = Pick<Measure, 'title' | 'unit' | 'kind' | 'format' | 'places' | 'direction'>
  & Partial<Pick<Measure, 'labels' | 'icon' | 'auto_source' | 'auto_scope_kind' | 'auto_scope_id' | 'auto_target_id' | 'auto_match'>>

export async function createMeasure(input: MeasureInput, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{
    entity: 'measure',
    entityId: id,
    patch: {
      title: input.title.trim(), unit: input.unit.trim(), kind: input.kind, format: input.format, places: input.places, direction: input.direction,
      icon: input.icon ?? null, auto_source: input.auto_source ?? '', auto_scope_kind: input.auto_scope_kind ?? '',
      auto_scope_id: input.auto_scope_id ?? null, auto_target_id: input.auto_target_id ?? null, auto_match: input.auto_match ?? '',
      position: now, created_at: now, deleted_at: null,
      ...(input.labels && { labels: input.labels }),
    },
  }])
  return id
}

export function updateMeasure(id: string, patch: Partial<MeasureInput>): Promise<void> {
  return mutateMany([{ entity: 'measure', entityId: id, patch }])
}

/** Delete a measure as one undoable batch; returns the undo entry's id for the toast. */
export async function deleteMeasure(m: Pick<Measure, 'id' | 'title'>, now = Date.now()): Promise<string | null> {
  await getDeviceId()
  const entry = await applyBatch(await toProposed([{ entity: 'measure', entityId: m.id, patch: { deleted_at: now } }]), { source: 'action', label: t('Deleted {title}', { title: m.title }) })
  return entry?.id ?? null
}

/** Record a reading: a value (read), or for a counted measure an amount added, or with `set` its new value (D1). */
export async function recordReading(measureId: string, date: string, value: number, note = '', set = false, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutate('goal_metric_entry', id, { goal_id: '', measure_id: measureId, date, value, mode: set ? 'set' : '', note, created_at: now, deleted_at: null })
  return id
}

/**
 * Correct a reading as one undoable batch (spec: correction with Undo); returns
 * the undo entry's id for the toast, or null when nothing changed.
 */
export async function correctReading(original: GoalMetricEntry, date: string, value: number, note: string): Promise<string | null> {
  const patch: Record<string, unknown> = {}
  if (date !== original.date) patch.date = date
  if (value !== original.value) patch.value = value
  if (note !== (original.note ?? '')) patch.note = note
  if (Object.keys(patch).length === 0) return null
  await getDeviceId()
  const entry = await applyBatch(await toProposed([{ entity: 'goal_metric_entry', entityId: original.id, patch }]), { source: 'action', label: t('Corrected the reading') })
  return entry?.id ?? null
}

/** Delete a reading as one undoable batch; returns the undo entry's id for the toast. */
export async function deleteReading(id: string, now = Date.now()): Promise<string | null> {
  await getDeviceId()
  const entry = await applyBatch(await toProposed([{ entity: 'goal_metric_entry', entityId: id, patch: { deleted_at: now } }]), { source: 'action', label: t('Deleted the reading') })
  return entry?.id ?? null
}
