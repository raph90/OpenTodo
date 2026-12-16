// What moves a stat, edited in place on its page (OpenSpec change stats, D2, D4):
// each effect's source, trigger and points, a measure's threshold and a daily cap.
import { useState, type FormEvent } from 'react'
import { isOpenActivity } from '../../lib/activities'
import { removeEffect } from '../../lib/activityActions'
import { composing } from '../../lib/composeKey'
import { isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { addStatEffect, updateStatEffect, type StatSource } from '../../lib/statActions'
import type { Effect, Label, Measure, Project, Task } from '../../lib/types'
import { Button, Input, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { readSigned } from '../habits/activities/readSigned'

type Kind = StatSource['kind']

/** The triggers each source has (D2); one with a single trigger shows no choice. */
const TRIGGERS: Record<Kind, readonly string[]> = {
  activity: [''], habit: ['done', 'tiny', 'missed'], task: [''], label: ['done', 'overdue'], project: ['done', 'overdue'], measure: ['over', 'under'],
}

export interface EffectSources {
  tasks: readonly Task[]
  projects: readonly Project[]
  labels: readonly Label[]
  measures: readonly Measure[]
}

function triggerName(trigger: string): string {
  switch (trigger) {
    case 'done': return t('done')
    case 'tiny': return t('tiny')
    case 'missed': return t('missed')
    case 'overdue': return t('late')
    case 'over': return t('over')
    case 'under': return t('under')
    default: return ''
  }
}

/** What one lot of points is for: "a serving", "a task a day". */
function perName(kind: string, trigger: string): string {
  if (kind === 'activity') return t('a serving')
  if (kind === 'task') return t('once')
  if (trigger === 'overdue') return t('a task a day')
  if (kind === 'label' || kind === 'project') return t('a task')
  return t('a day')
}

const num = (v: number) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 2 }).format(Math.abs(v))
const signed = (v: number) => `${v < 0 ? '−' : '+'}${num(v)}`

export function sourceName(e: Pick<Effect, 'source_kind' | 'source_id'>, s: EffectSources): string {
  switch (e.source_kind) {
    case 'label': { const l = s.labels.find((x) => x.id === e.source_id && !x.deleted_at); return l ? `#${l.name}` : t('Deleted') }
    case 'project': return s.projects.find((x) => x.id === e.source_id && !x.deleted_at)?.name ?? t('Deleted')
    case 'measure': return s.measures.find((x) => x.id === e.source_id && !x.deleted_at)?.title ?? t('Deleted')
    default: return s.tasks.find((x) => x.id === e.source_id && !x.deleted_at)?.title ?? t('Deleted')
  }
}

/** What an effect's points are for, beside its points field: "a serving", "late · a task a day, cap −5", "over 20 · a day". */
export function effectRule(e: Pick<Effect, 'source_kind' | 'trigger' | 'threshold' | 'cap'>): string {
  const when = e.source_kind === 'measure' ? `${triggerName(e.trigger)} ${num(e.threshold)}` : triggerName(e.trigger)
  const points = perName(e.source_kind, e.trigger)
  const cap = e.cap !== null && e.cap !== undefined ? t('cap {cap}', { cap: signed(e.cap) }) : ''
  return [when, [points, cap].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

function PointsCell({ effect }: { effect: Effect }) {
  const [text, setText] = useState(signed(effect.amount))
  const save = () => {
    const n = readSigned(text)
    if (n === null || n === 0) return setText(signed(effect.amount))
    if (n !== effect.amount) act(updateStatEffect(effect.id, { amount: n }))
  }
  return <Input aria-label={t('Points')} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={save}
    onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} className="w-24 shrink-0 tabular-nums" data-effect-amount={effect.id} />
}

export function StatEffectsEditor({ statId, effects, sources }: { statId: string; effects: readonly Effect[]; sources: EffectSources }) {
  const [pick, setPick] = useState('')
  const [trigger, setTrigger] = useState('')
  const [amount, setAmount] = useState('')
  const [threshold, setThreshold] = useState('')
  const [cap, setCap] = useState('')
  const [kind, id] = (pick ? pick.split(':') : ['', '']) as [Kind | '', string]
  const triggers = kind ? TRIGGERS[kind] : ['']
  const chosen = triggers.includes(trigger) ? trigger : triggers[0]
  const n = readSigned(amount)
  const limit = threshold.trim() === '' ? null : readSigned(threshold)
  const capN = cap.trim() === '' ? null : readSigned(cap)
  const ready = !!kind && n !== null && n !== 0 && (kind !== 'measure' || limit !== null) && (cap.trim() === '' || (capN !== null && capN !== 0))

  const groups: { label: string; kind: Kind; rows: { id: string; title: string }[] }[] = [
    { label: t('Activities'), kind: 'activity', rows: sources.tasks.filter(isOpenActivity) },
    { label: t('Habits'), kind: 'habit', rows: sources.tasks.filter(isOpenHabit) },
    { label: t('Projects'), kind: 'project', rows: sources.projects.filter((p) => !p.deleted_at).map((p) => ({ id: p.id, title: p.name })) },
    { label: t('Labels'), kind: 'label', rows: sources.labels.filter((l) => !l.deleted_at).map((l) => ({ id: l.id, title: `#${l.name}` })) },
    { label: t('Measures'), kind: 'measure', rows: sources.measures.filter((m) => !m.deleted_at) },
    { label: t('Tasks'), kind: 'task', rows: sources.tasks.filter((x) => !x.habit && !x.completed_at && !x.deleted_at && !x.series_id) },
  ]

  function add(e: FormEvent) {
    e.preventDefault()
    if (!ready || !kind) return
    act(addStatEffect(statId, { kind, id }, { trigger: chosen, amount: n!, threshold: limit ?? 0, cap: capN }))
    setPick('')
    setAmount('')
    setThreshold('')
    setCap('')
  }
  const remove = (e: Effect) => act(removeEffect(e.id).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))

  return (
    <div data-stat-effects>
      {effects.length > 0 && (
        <ul className="mb-3 space-y-1">
          {effects.map((e) => {
            const name = sourceName(e, sources)
            return (
              <li key={e.id} className="flex items-center gap-3 text-meta" data-effect={e.id}>
                <PointsCell key={e.amount} effect={e} />
                <span className="min-w-0 flex-1 truncate" data-effect-text>
                  <span className="text-default">{name}</span>
                  <span className="text-muted">{' · '}{effectRule(e)}</span>
                </span>
                <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name })} onClick={() => remove(e)} data-effect-remove />
              </li>
            )
          })}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={add} data-stat-effect-form>
        <Select aria-label={t('Source')} value={pick} onChange={(e) => { setPick(e.target.value); setTrigger('') }} className="min-w-0 basis-full sm:flex-1 sm:basis-48" data-effect-source>
          <option value="">{t('Choose what moves it…')}</option>
          {groups.filter((g) => g.rows.length > 0).map((g) => (
            <optgroup key={g.kind} label={g.label}>
              {g.rows.map((r) => <option key={r.id} value={`${g.kind}:${r.id}`}>{r.title}</option>)}
            </optgroup>
          ))}
        </Select>
        {triggers.length > 1 && (
          <Select aria-label={t('When')} value={chosen} onChange={(e) => setTrigger(e.target.value)} className="w-32" data-effect-trigger>
            {triggers.map((x) => <option key={x} value={x}>{triggerName(x)}</option>)}
          </Select>
        )}
        {kind === 'measure' && <Input aria-label={t('Threshold')} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder={t('Threshold')} className="w-24" data-effect-threshold />}
        <Input aria-label={t('Points')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="−1" className="w-20 flex-1 sm:flex-none" data-effect-new-amount />
        <Input aria-label={t('Daily cap (optional)')} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={t('Cap')} className="w-20 flex-1 sm:flex-none" data-effect-cap />
        <Button type="submit" size="sm" variant="secondary" disabled={!ready} data-effect-add>{t('Add')}</Button>
      </form>
    </div>
  )
}
