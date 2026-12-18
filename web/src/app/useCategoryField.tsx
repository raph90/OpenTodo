import { useState } from 'react'
import { t } from '../lib/i18n'
import { createLabel } from '../lib/labels'
import { useLabels } from '../lib/localData'
import { useAction } from '../lib/useAction'
import { Combobox, ErrorText, LabelChip } from '../ui'

export function useCategoryField(original: string[] = []) {
  const labels = useLabels()
  const [draft, setDraft] = useState<string[]>()
  const { busy, run, error } = useAction()
  const selected = draft ?? original
  const chosen = labels.filter((l) => selected.includes(l.id))
  // Only offer visible labels, but never discard IDs from another workspace.
  const toggle = (id: string) => setDraft((prev) => {
    const ids = prev ?? original
    return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
  })
  const field = (
    <div className="space-y-1">
      {chosen.length > 0 && <div className="flex flex-wrap gap-1">
        {chosen.map((l) => <LabelChip key={l.id} name={l.name} color={l.color} onRemove={() => toggle(l.id)} />)}
      </div>}
      <Combobox label={t('Labels')} placeholder={t('Add label…')} emptyText={t('No labels yet. Type a name and press Enter.')}
        source={labels} getKey={(l) => l.id} getLabel={(l) => l.name} multiple selected={selected} rankContext="label"
        onPick={(l) => toggle(l.id)} onCreate={(name) => run(async () => toggle(await createLabel({ name })))} />
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )
  return { field, busy, patch: draft ? { labels: draft } : {} }
}
