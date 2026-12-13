// A goal's description (OpenSpec change goal-description, design D2-D3): the
// shared note block at the top of the goal page. Goals are personal, so whoever
// sees one may edit it. Shift+P (`goal.note`) and the page's "Add description"
// open it in place; an empty description draws nothing.
import { useShortcutScope } from '../shortcuts'
import { keysOf } from '../../lib/shortcuts'
import { t } from '../../lib/i18n'
import type { Goal } from '../../lib/types'
import { EntityNote } from '../EntityNote'

export function GoalNote({ goal, editing, onEditingChange }: { goal: Goal; editing: boolean; onEditingChange: (editing: boolean) => void }) {
  useShortcutScope('view', {
    'goal.note': () => { onEditingChange(true) },
  }, { view: 'goals' })
  if (!editing && !(goal.description ?? '').trim()) return null
  return (
    <EntityNote entity="goal" row={goal} editable editing={editing} onEditingChange={onEditingChange}
      label={t('Goal description')} editLabel={t('Edit the goal description ({keys})', { keys: keysOf('goal.note') })}
      dataKey="data-goal-note" />
  )
}
