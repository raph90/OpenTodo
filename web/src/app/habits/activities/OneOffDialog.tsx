// Log a one-off (fork change activity-one-off): something that happened once, its day,
// and what it moved. It gets no activity page and no place in a list; a stat's
// breakdown and the day's totals show it.
import { useState, type FormEvent } from 'react'
import { logOneOff, type EffectTarget } from '../../../lib/activityActions'
import { t } from '../../../lib/i18n'
import { Button, Dialog, ErrorText, Field, IconButton, Input, Select, SignedInput } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { activityGoals, countedMeasures } from './effectText'
import { readSigned } from './readSigned'
import type { ActivitiesModel } from './useActivitiesModel'

type Row = { key: number; pick: string; amount: string }

export function OneOffDialog({ model, onClose }: { model: ActivitiesModel; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(model.today)
  const [rows, setRows] = useState<Row[]>([{ key: 0, pick: '', amount: '' }])
  const [error, setError] = useState<string>()
  const targets = [
    ...model.stats.map((s) => ({ key: `stat:${s.id}`, label: s.title })),
    ...countedMeasures(model.measures).map((m) => ({ key: `measure:${m.id}`, label: m.title })),
    ...activityGoals(model.goals).map((g) => ({ key: `goal:${g.id}`, label: g.title })),
  ]
  const edit = (key: number, patch: Partial<Row>) => { setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r))); setError(undefined) }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError(t('Name it'))
    if (!date || date > model.today) return setError(t('Choose today or an earlier day'))
    const effects: { target: EffectTarget; amount: number }[] = []
    for (const r of rows) {
      if (!r.pick && !r.amount.trim()) continue
      const n = readSigned(r.amount)
      if (!r.pick || n === null || n === 0) return setError(t('Choose what it moved and by how much'))
      const [kind, id] = r.pick.split(':') as [EffectTarget['kind'], string]
      effects.push({ target: { kind, id }, amount: n })
    }
    act(logOneOff({ title, date, effects }, { today: model.today }).then((r) => {
      if (r) showUndoToast(r.label, r.entry.id)
      onClose()
    }))
  }
  return (
    <Dialog title={t('Log a one-off')} size="md" placement="sheet" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" data-one-off>
        <Field label={t('Name')}>
          <Input autoFocus value={title} onChange={(e) => { setTitle(e.target.value); setError(undefined) }} data-one-off-title />
        </Field>
        <Field label={t('Date')}>
          <Input type="date" required max={model.today} value={date} onChange={(e) => setDate(e.target.value)} className="w-44" data-one-off-date />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-meta font-medium text-muted">{t('What it moved')}</legend>
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-2" data-one-off-effect>
              <Select aria-label={t('Moves')} value={r.pick} onChange={(e) => edit(r.key, { pick: e.target.value })} className="min-w-0 flex-1" data-one-off-target>
                <option value="">{t('Choose a stat, measure or goal…')}</option>
                {targets.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </Select>
              <SignedInput aria-label={t('Amount')} value={r.amount} onValueChange={(v) => edit(r.key, { amount: v })} placeholder="+1" className="w-24" data-one-off-amount />
              {rows.length > 1 && <IconButton icon="x" label={t('Remove')} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} />}
            </div>
          ))}
          <Button type="button" size="sm" variant="ghost" icon="plus" className="self-start"
            onClick={() => setRows([...rows, { key: Math.max(...rows.map((x) => x.key)) + 1, pick: '', amount: '' }])} data-one-off-add>{t('Another')}</Button>
        </fieldset>
        {error && <ErrorText data-one-off-error>{error}</ErrorText>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" size="sm" variant="primary" data-one-off-save>{t('Log')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
