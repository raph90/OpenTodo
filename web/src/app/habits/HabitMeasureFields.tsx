import { currentLocale, t } from '../../lib/i18n'
import { useEffectRows, useMeasureRows } from '../../lib/localData'
import { habitMeasureLinks, writableMeasure, type MeasureLinkEdit } from '../../lib/habitMeasureLinks'
import { parseMeasure } from '../../lib/measures'
import { Combobox, Field, IconButton, Input } from '../../ui'

export function useHabitMeasureDraft(seriesId: string, draft: Record<string, string | null>) {
  const measures = useMeasureRows().filter(writableMeasure)
  const links = habitMeasureLinks(seriesId, useEffectRows())
  const edits: MeasureLinkEdit[] = []
  const fields = measures.map((m) => {
    const link = links.find((e) => e.target_id === m.id)
    const text = draft[m.id] !== undefined ? draft[m.id] : link ? String(link.preset ?? '') : null
    const preset = text?.trim() ? parseMeasure(m, text, currentLocale()) : null
    const invalid = !!text?.trim() && (preset === null || (m.kind === 'counted' && preset === 0))
    if (draft[m.id] !== undefined && (Boolean(link) !== (text !== null) || (link?.preset ?? null) !== preset)) {
      edits.push({ id: m.id, preset, remove: text === null })
    }
    return { m, text, invalid }
  })
  return { fields, edits, invalid: fields.some((f) => f.invalid) }
}

export function HabitMeasureFields({ fields, change }: {
  fields: ReturnType<typeof useHabitMeasureDraft>['fields']
  change: (id: string, text: string | null) => void
}) {
  if (!fields.length) return null
  return <details>
    <summary className="cursor-pointer text-body font-medium text-default">{t('Measures at check-in')}</summary>
    <div className="mt-2 space-y-3">
      <Combobox label={t('Add measure')} placeholder={t('Add measure')} source={fields.filter(({ text }) => text === null).map(({ m }) => m)}
        getKey={(m) => m.id} getLabel={(m) => m.title} onPick={(m) => change(m.id, '')} />
      {fields.map(({ m, text, invalid }) => text !== null && <div key={m.id} className="space-y-1">
      <div className="flex items-center justify-between gap-2"><span>{m.title}</span>
        <IconButton icon="x" size="sm" label={t('Remove {name}', { name: m.title })} onClick={() => change(m.id, null)} /></div>
      <Field label={t('Suggested value (optional)')} error={invalid ? t('Enter a valid reading for {title}', { title: m.title }) : undefined}>
        <Input value={text} placeholder={m.unit} aria-label={t('Suggested value for {title}', { title: m.title })} onChange={(e) => change(m.id, e.target.value)} />
      </Field>
    </div>)}</div>
  </details>
}
