import { useState } from 'react'
import { isListedActivity } from '../../lib/activities'
import type { ActivityEdit } from '../../lib/activityLinks'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useEffectRows } from '../../lib/localData'
import { Combobox, IconButton, Switch } from '../../ui'

export function useActivityFields(source: string) {
  const [draft, setDraft] = useState<Record<string, boolean | null>>({})
  const activities = useAllTaskRows().filter((a) => isListedActivity(a) && !a.project_id)
  const links = useEffectRows().filter((e) => !e.deleted_at && e.source_kind === 'habit' && e.source_id === source && e.target_kind === 'activity')
  const edits: ActivityEdit[] = []
  const fields = activities.map((a) => {
    const link = links.find((e) => e.target_id === a.id)
    const stored = link ? link.trigger === 'check_in' : null
    const reverse = draft[a.id] === undefined ? stored : draft[a.id]
    if (stored !== reverse) edits.push({ id: a.id, reverse })
    return { id: a.id, title: a.title, reverse }
  })
  return { fields, edits, change: (id: string, reverse: boolean | null) => setDraft((old) => ({ ...old, [id]: reverse })) }
}

export function ActivityFields({ fields, change }: ReturnType<typeof useActivityFields>) {
  if (!fields.length) return null
  return <details data-activity-links>
    <summary className="cursor-pointer text-body font-medium text-default">{t('Activities at check-in')}</summary>
    <div className="mt-2 space-y-3">
      <Combobox label={t('Add activity')} placeholder={t('Add activity')} source={fields.filter((a) => a.reverse === null)}
        getKey={(a) => a.id} getLabel={(a) => a.title} onPick={(a) => change(a.id, false)} />
      {fields.map(({ id, title, reverse }) => reverse !== null && <div key={id} className="space-y-1">
        <div className="flex items-center justify-between gap-2"><span>{title}</span>
          <IconButton icon="x" size="sm" label={t('Remove {name}', { name: title })} onClick={() => change(id, null)} /></div>
        <Switch checked={reverse} onChange={(value) => change(id, value)} label={t('Also check in this habit')} />
      </div>)}
    </div>
  </details>
}
