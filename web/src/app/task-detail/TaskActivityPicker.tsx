import { useTaskDraft } from './taskDraft'
import { isListedActivity } from '../../lib/activities'
import { taskActivityEdit } from '../../lib/activityLinks'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useEffectRows } from '../../lib/localData'
import { mutateMany } from '../../lib/ops'
import { ComboboxPanel, IconButton } from '../../ui'
import { act } from '../actionError'

export function TaskActivityPicker({ taskId, userId, close }: { taskId: string; userId: string; close: () => void }) {
  const activities = useAllTaskRows().filter((a) => isListedActivity(a) && !a.project_id)
  const draftTask = useTaskDraft()
  const live = useEffectRows()
  const link = (draftTask?.effects ?? live).find((e) => e.source_kind === 'task' && e.source_id === taskId && e.target_kind === 'activity')
  const selected = link && !link.deleted_at ? activities.find((a) => a.id === link.target_id) : null
  const save = (id: string | null) => draftTask ? draftTask.activity(id) : act(mutateMany([taskActivityEdit(taskId, id, userId, link?.id)]).then(close))
  return <div className="space-y-2">
    {link && !link.deleted_at && <div className="flex items-center justify-between gap-2">
      <span>{selected?.title ?? t('Deleted')}</span>
      <IconButton icon="x" label={t('Remove {name}', { name: selected?.title ?? t('Deleted') })} onClick={() => save(null)} />
    </div>}
    <ComboboxPanel label={t('Activity')} placeholder={t('Find an activity…')} source={activities.filter((a) => a.id !== selected?.id)}
      getKey={(a) => a.id} getLabel={(a) => a.title} onPick={(a) => save(a.id)} />
  </div>
}
