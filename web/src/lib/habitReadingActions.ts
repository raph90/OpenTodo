import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { logicalToday } from './dates'
import { habitMeasureLinks, readingChanges, writableMeasure, type ReadingValue } from './habitMeasureLinks'
import { applyChanges } from './habitActions'
import { t } from './i18n'
import { habitReadingRequest } from './habitReadingStore'

async function readingFields(seriesId: string) {
  const links = habitMeasureLinks(seriesId, await db.effects.where('source_id').equals(seriesId).toArray())
  const measures = await db.measures.bulkGet(links.map((link) => link.target_id))
  return links.flatMap((link, index) => {
    const measure = measures[index]
    return measure && writableMeasure(measure) ? [{ measure, preset: link.preset ?? null }] : []
  })
}

export function useHabitReadingFields(seriesId: string | null) {
  return useLiveQuery(() => seriesId ? readingFields(seriesId) : [], [seriesId])
}

export async function offerReadings(seriesId: string, submission: string, date: string) {
  const fields = await readingFields(seriesId)
  if (fields.length) habitReadingRequest.enqueue({ submission, seriesId, fields, date, now: Date.now() })
}

export async function validatedReadingChanges(seriesId: string, submission: string, date: string, values: readonly ReadingValue[], now: number) {
  if (!values.length) return []
  if (date > logicalToday()) throw new Error(t('Choose today or an earlier day'))
  const fields = await readingFields(seriesId)
  for (const { id, value } of values) {
    const field = fields.find((f) => f.measure.id === id)
    if (!field) throw new Error(t('This measure is no longer linked to the habit.'))
    if (!Number.isFinite(value) || (field.measure.kind === 'counted' && value === 0)) throw new Error(t('Enter a valid reading for {title}', { title: field.measure.title }))
  }
  return readingChanges(submission, date, values, now)
}

export async function saveHabitReadings(seriesId: string, submission: string, date: string, values: ReadingValue[], now: number) {
  if (!values.length) return null
  return applyChanges(await validatedReadingChanges(seriesId, submission, date, values, now), t('Recorded measure readings'))
}
