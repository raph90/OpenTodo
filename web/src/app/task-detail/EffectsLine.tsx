// The Effects line of a task page (fork: task-effects): the activity completing the task
// logs and the stats it moves, each opening its editor. Absent while the task moves nothing,
// or while the space each lives in (Habits, Goals) is off.
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useEffectRows, useStatRows } from '../../lib/localData'
import type { FacetPart } from '../../lib/facets'
import type { Task } from '../../lib/types'
import { FacetLine } from './FacetLine'
import { showTaskDialog } from './taskDialogs'
import { activityLinkOf, pointsText, statEffectsOf } from './taskEffects'

export function EffectsLine({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const effects = useEffectRows()
  const rows = useAllTaskRows()
  const stats = useStatRows()
  // Each half shows while its space is on: Habits for the activity, Goals for stats.
  const link = useHabitsEnabled() ? activityLinkOf(task, effects) : undefined
  const moves = useGoalsEnabled() ? statEffectsOf(task, effects) : []
  if (!link && !moves.length) return null
  const parts: FacetPart[] = []
  if (link) parts.push({ id: 'effect-activity', text: rows.find((a) => a.id === link.target_id)?.title || t('Deleted') })
  for (const e of moves) parts.push({ id: `effect-stat:${e.id}`, text: `${pointsText(e.amount)} ${stats.find((s) => s.id === e.target_id)?.title ?? t('Deleted')}` })
  return (
    <FacetLine facet="effects" icon="activity" name={t('Effects')} parts={parts} readOnly={readOnly}
      onPart={(p) => showTaskDialog(task.id, p.id === 'effect-activity' ? 'activity' : 'stats')} />
  )
}
