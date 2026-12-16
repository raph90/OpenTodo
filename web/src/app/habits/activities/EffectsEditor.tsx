// What an activity moves, edited in place (OpenSpec change activities, D6): on
// an activity's page its effects on counted measures and Average goals; in the
// goal form the activities that count towards the goal.
import { useState, type FormEvent } from 'react'
import { addEffect, removeEffect, updateEffect } from '../../../lib/activityActions'
import { t } from '../../../lib/i18n'
import type { Effect, Goal, Measure, Stat, Task } from '../../../lib/types'
import { Button, Input, Select } from '../../../ui'
import { act } from '../../actionError'
import { showUndoToast } from '../../bulk/toastStore'
import { composing } from '../../../lib/composeKey'
import { readSigned } from './readSigned'
import { activityGoals, countedMeasures, targetName } from './effectText'

type Props = {
  effects: readonly Effect[]
  measures: readonly Measure[]
  goals: readonly Goal[]
  /** Stats an activity's serving moves by points (stats D4). */
  stats?: readonly Stat[]
} & ({ source: Task; activities?: never; goalId?: never } | { goalId: string; activities: readonly Task[]; source?: never })

function AmountCell({ effect }: { effect: Effect }) {
  const [text, setText] = useState(String(effect.amount))
  const save = () => {
    const n = readSigned(text)
    if (n === null || n === 0) return setText(String(effect.amount))
    if (n !== effect.amount) act(updateEffect(effect.id, { amount: n }))
  }
  return <Input aria-label={t('Amount per unit')} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={save}
    onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} className="w-24" data-effect-amount={effect.id} />
}

export function EffectsEditor(p: Props) {
  const targets = p.source ? [
    ...countedMeasures(p.measures).map((m) => ({ key: `measure:${m.id}`, label: m.title })),
    ...activityGoals(p.goals).map((g) => ({ key: `goal:${g.id}`, label: g.title })),
    ...(p.stats ?? []).map((s) => ({ key: `stat:${s.id}`, label: t('{stat} (points a serving)', { stat: s.title }) })),
  ] : p.activities.map((a) => ({ key: a.id, label: a.title }))
  const [pick, setPick] = useState('')
  const [amount, setAmount] = useState('')
  const n = readSigned(amount)
  const ready = !!pick && n !== null && n !== 0
  function add(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    if (p.source) {
      const [kind, id] = pick.split(':') as ['measure' | 'goal' | 'stat', string]
      act(addEffect(p.source.id, { kind, id }, n!))
    } else act(addEffect(pick, { kind: 'goal', id: p.goalId }, n!))
    setPick('')
    setAmount('')
  }
  const remove = (e: Effect) => act(removeEffect(e.id).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))
  return (
    <div data-effects-editor>
      {p.effects.length > 0 && (
        <ul className="mb-3 space-y-1">
          {p.effects.map((e) => {
            const name = p.source ? targetName(e, p.measures, p.goals, p.stats) : (p.activities.find((a) => a.id === e.source_id)?.title ?? t('Deleted'))
            return (
              <li key={e.id} className="flex items-center gap-2 text-meta" data-effect={e.id}>
                <AmountCell key={e.amount} effect={e} />
                <span className="min-w-0 flex-1 truncate text-default" data-effect-text>{name}</span>
                <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name })} onClick={() => remove(e)} data-effect-remove />
              </li>
            )
          })}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={add} data-effect-add-form>
        <Select aria-label={p.source ? t('Moves') : t('Activity')} value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 basis-40" data-effect-target>
          <option value="">{p.source ? t('Choose a measure, goal or stat…') : t('Choose an activity…')}</option>
          {targets.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </Select>
        <Input aria-label={t('Amount per unit')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="+1" className="w-24" data-effect-new-amount />
        <Button type="submit" size="sm" variant="secondary" disabled={!ready} data-effect-add>{t('Add')}</Button>
      </form>
    </div>
  )
}
