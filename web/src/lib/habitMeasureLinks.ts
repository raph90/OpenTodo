import { nameId } from './ids'
import type { Change } from './ops'
import type { Effect, Measure } from './types'

export type MeasureLinkEdit = { id: string; preset: number | null; remove?: boolean }
export type ReadingValue = { id: string; value: number }

export function writableMeasure(m: Measure): boolean {
  return !m.deleted_at && (m.kind === 'read' || m.kind === 'counted')
}

export function habitMeasureLinks(seriesId: string, effects: readonly Effect[]): Effect[] {
  return effects.filter((e) => !e.deleted_at && e.source_kind === 'habit' && e.source_id === seriesId && e.target_kind === 'measure')
}

export function linkChanges(seriesId: string, edits: readonly MeasureLinkEdit[], now: number): Change[] {
  return edits.map(({ id, preset, remove }) => ({
    entity: 'effect', entityId: nameId('habit-measure-link', `${seriesId}:${id}`),
    patch: remove ? { deleted_at: now } : {
      source_kind: 'habit', source_id: seriesId, target_kind: 'measure', target_id: id,
      preset, created_at: now, deleted_at: null,
    },
  }))
}

export function readingChanges(submission: string, date: string, values: readonly ReadingValue[], now: number): Change[] {
  return values.map(({ id, value }) => ({
    entity: 'goal_metric_entry', entityId: nameId('habit-reading', `${submission}:${id}`),
    patch: { measure_id: id, goal_id: '', date, value, mode: '', note: '', created_at: now, deleted_at: null },
  }))
}
