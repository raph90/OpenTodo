// How an effect reads (activities D6): "+£14 Takeaway spend", "+1,200 kcal ≤ 600 treat kcal".
import { currentLocale, t } from '../../../lib/i18n'
import { formatMeasure, shownAs } from '../../../lib/measures'
import type { Effect, Goal, Measure, Stat } from '../../../lib/types'

/** The goals an effect can target: Average goals that read activities. */
export function activityGoals(goals: readonly Goal[]): Goal[] {
  return goals.filter((g) => !g.deleted_at && g.metric_kind === 'average' && g.metric_source === 'activities')
}

/** The measures an effect can target: counted ones only (spec: Activity amounts on counted measures). */
export function countedMeasures(measures: readonly Measure[]): Measure[] {
  return measures.filter((m) => !m.deleted_at && m.kind === 'counted')
}

/** The effect's amount in its target's terms, signed. */
export function effectAmount(e: Pick<Effect, 'amount' | 'target_kind' | 'target_id'>, measures: readonly Measure[], goals: readonly Goal[]): string {
  const sign = e.amount < 0 ? '−' : '+'
  const abs = Math.abs(e.amount)
  if (e.target_kind === 'measure') {
    const m = measures.find((x) => x.id === e.target_id)
    if (m) return sign + formatMeasure({ ...shownAs(m), places: Number.isInteger(abs) ? 0 : 2 }, abs, currentLocale())
  }
  const g = e.target_kind === 'goal' ? goals.find((x) => x.id === e.target_id) : undefined
  const places = Number.isInteger(abs) ? 0 : Number.isInteger(abs * 10) ? 1 : 2
  return sign + formatMeasure({ unit: g?.metric_unit ?? '', format: 'number', places }, abs, currentLocale())
}

/** The target's name, or Deleted when it is gone. */
export function targetName(e: Pick<Effect, 'target_kind' | 'target_id'>, measures: readonly Measure[], goals: readonly Goal[], stats: readonly Stat[] = []): string {
  const row = e.target_kind === 'stat' ? stats.find((x) => x.id === e.target_id) : e.target_kind === 'measure' ? measures.find((x) => x.id === e.target_id) : goals.find((x) => x.id === e.target_id)
  return row && !row.deleted_at ? row.title : t('Deleted')
}

/** One line of an activity's effects. */
export function effectsLine(effects: readonly Effect[], measures: readonly Measure[], goals: readonly Goal[], stats: readonly Stat[] = []): string {
  return effects.map((e) => `${effectAmount(e, measures, goals)} ${targetName(e, measures, goals, stats)}`).join(' · ')
}
