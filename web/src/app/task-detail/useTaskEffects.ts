import { useTaskDraft } from './taskDraft'
// What completing a task moves, in words, and what Add offers for it (fork: task-effects):
// shared by the panel's Effects line, the task page's facts and the phone task page.
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { isListedActivity } from '../../lib/activities'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useEffectRows, useStatRows } from '../../lib/localData'
import type { Effect, Stat, Task } from '../../lib/types'
import type { FactOffer } from './AddFactMenu'
import { showTaskDialog } from './taskDialogs'
import { activityLinkOf, pointsText, statEffectsOf } from './taskEffects'

/** A stat a task's points can move: live, and effort (fork: task-effects, PR #142 review). */
export const liveEffortStat = (s: Stat) => !s.deleted_at && s.kind === 'effort'

export function useTaskEffects(task: Task) {
  const draftTask = useTaskDraft()
  const live = useEffectRows()
  const effects = draftTask?.effects ?? live
  const rows = useAllTaskRows()
  // Points move effort stats only (statViews); a deleted stat or activity moves nothing, its effect kept for a restore.
  const stats = useStatRows().filter(liveEffortStat)
  // An occurrence's effects are its series': a habit series, or a finished one, decides (occurrence records do not carry `habit`).
  const series = task.series_id ? rows.find((x) => x.id === task.series_id) : undefined
  const source = series ?? task
  // Each half shows while its space is on: Habits for the activity, Goals for stats.
  const habitsOn = useHabitsEnabled() && !task.habit && !source.habit
  // Offered only once there is something to pick: an activity, a stat.
  const anyActivity = rows.some((a) => isListedActivity(a) && !a.project_id)
  const goalsOn = useGoalsEnabled()
  const linked = habitsOn ? activityLinkOf(task, effects) : undefined
  const activity = linked && rows.find((a) => a.id === linked.target_id && !a.deleted_at)
  const link = activity ? linked : undefined
  const moves = goalsOn ? statEffectsOf(task, effects).filter((e) => stats.some((s) => s.id === e.target_id)) : []
  const parts: { id: string; text: string }[] = []
  if (link && activity) parts.push({ id: `effect:${link.id}`, text: activity.title || t('Untitled') })
  // A daily cap set on the stat's page is part of what completing moves: "+5 Energy, cap +2".
  for (const e of moves) parts.push({ id: `effect:${e.id}`, text: `${pointsText(e.amount)} ${stats.find((s) => s.id === e.target_id)!.title}${capText(e)}` })
  const offers: FactOffer[] = [
    ...(habitsOn && anyActivity && !link && !source.completed_at ? [{ id: 'activity', label: t('Activity'), icon: 'activity' as const }] : []),
    ...(goalsOn && !moves.length && stats.length ? [{ id: 'stat', label: t('Stat'), icon: 'trending-up' as const }] : []),
  ]
  return {
    parts,
    /** The parts as one value, or null when completing the task moves nothing shown. */
    text: parts.length ? parts.map((p) => p.text).join(' · ') : null,
    offers,
    /** The dialog's halves: the activity while Habits is on and there is one (or one is linked), stats while Goals is on. */
    activityOn: habitsOn && (anyActivity || !!link),
    goalsOn,
    /** Opens the task's Effects dialog, after the menu that asked gave focus back. */
    open: draftTask?.openEffects ?? (() => requestAnimationFrame(() => showTaskDialog(task.id, 'effects'))),
  }
}

/** ", cap +2" for an effect with a daily cap, else nothing. */
export function capText(e: Pick<Effect, 'cap'>): string {
  return e.cap !== null && e.cap !== undefined ? `, ${t('cap {cap}', { cap: pointsText(e.cap) })}` : ''
}
