// The Effects line of the task panel (fork: task-effects): the activity completing the task
// logs and the stats it moves; a part opens the Effects dialog. Absent while the task moves
// nothing, or while the space each lives in (Habits, Goals) is off.
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { FacetLine } from './FacetLine'
import { useTaskEffects } from './useTaskEffects'

export function EffectsLine({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const fx = useTaskEffects(task)
  if (!fx.parts.length) return null
  return <FacetLine facet="effects" icon="activity" name={t('Effects')} parts={fx.parts} readOnly={readOnly} onPart={fx.open} />
}
