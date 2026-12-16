// What moves a stat, edited in place on its page (OpenSpec change stats, D2, D4):
// each effect's source, trigger and points, a measure's threshold and a daily cap.
import { useState, type FormEvent } from 'react'
import { isOpenActivity } from '../../lib/activities'
import { removeEffect } from '../../lib/activityActions'
import { composing } from '../../lib/composeKey'
import { isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { addStatEffect, addStatHold, updateStatEffect, type StatSource } from '../../lib/statActions'
import type { Effect, Goal, Stat, Label, Measure, Project, Task } from '../../lib/types'
import { Button, Input, Select, Tooltip } from '../../ui'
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
  goals?: readonly Goal[]
  stats?: readonly Stat[]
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
/** A threshold keeps its sign: "under −5". */
const plain = (v: number) => `${v < 0 ? '−' : ''}${num(v)}`
/** An editable number: every digit kept, a true minus or a plus. */
const exact = (v: number, sign = true) => `${v < 0 ? '−' : sign ? '+' : ''}${Math.abs(v)}`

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
  const when = e.source_kind === 'measure' ? `${triggerName(e.trigger)} ${plain(e.threshold)}` : triggerName(e.trigger)
  const points = perName(e.source_kind, e.trigger)
  const cap = e.cap !== null && e.cap !== undefined ? t('cap {cap}', { cap: signed(e.cap) }) : ''
  return [when, [points, cap].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

function PointsCell({ effect }: { effect: Effect }) {
  const [text, setText] = useState(exact(effect.amount))
  const save = () => {
    const n = readSigned(text)
    if (n === null || n === 0) return setText(exact(effect.amount))
    if (n !== effect.amount) act(updateStatEffect(effect.id, { amount: n }))
  }
  return <Input aria-label={t('Points')} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={save}
    onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} className="w-24 shrink-0 tabular-nums" data-effect-amount={effect.id} />
}

/** An effect's trigger, threshold and cap, changed in place: the rule opens this row, Save writes only what changed. */
function RuleCell({ effect }: { effect: Effect }) {
  const [open, setOpen] = useState(false)
  const triggers = TRIGGERS[effect.source_kind as Kind] ?? ['']
  const [trigger, setTrigger] = useState(effect.trigger)
  const [threshold, setThreshold] = useState(exact(effect.threshold, false))
  const [cap, setCap] = useState(effect.cap == null ? '' : exact(effect.cap))
  const close = () => {
    setTrigger(effect.trigger)
    setThreshold(exact(effect.threshold, false))
    setCap(effect.cap == null ? '' : exact(effect.cap))
    setOpen(false)
  }
  const limit = readSigned(threshold)
  const capN = cap.trim() === '' ? null : readSigned(cap)
  const ok = (effect.source_kind !== 'measure' || limit !== null) && (cap.trim() === '' || (capN !== null && capN !== 0))
  if (!open) {
    return (
      <Tooltip label={t('Change when it counts')}>
        <button type="button" className="min-w-0 flex-1 truncate text-start text-muted hover:text-default" onClick={() => setOpen(true)} data-effect-rule={effect.id}>
          {effectRule(effect)}
        </button>
      </Tooltip>
    )
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (!ok) return
    const patch: Partial<Pick<Effect, 'trigger' | 'threshold' | 'cap'>> = {}
    if (trigger !== effect.trigger) patch.trigger = trigger
    if (effect.source_kind === 'measure' && limit !== effect.threshold) patch.threshold = limit!
    if (capN !== effect.cap) patch.cap = capN
    if (Object.keys(patch).length) act(updateStatEffect(effect.id, patch))
    setOpen(false)
  }
  return (
    <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={save} data-effect-rule-form={effect.id}>
      {triggers.length > 1 && (
        <Select aria-label={t('When')} value={trigger} onChange={(e) => setTrigger(e.target.value)} className="w-28" data-effect-rule-trigger>
          {triggers.map((x) => <option key={x} value={x}>{triggerName(x)}</option>)}
        </Select>
      )}
      {effect.source_kind === 'measure' && (
        <Input aria-label={t('Threshold')} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-20" data-effect-rule-threshold />
      )}
      <Input aria-label={t('Daily cap')} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={t('Cap')} className="w-20" data-effect-rule-cap />
      <Button type="submit" size="sm" disabled={!ok} data-effect-rule-save>{t('Save')}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={close}>{t('Cancel')}</Button>
    </form>
  )
}

export function StatEffectsEditor({ statId, effects, sources, holding }: { holding?: boolean; statId: string; effects: readonly Effect[]; sources: EffectSources }) {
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
  const ready = holding ? !!kind && kind !== 'measure' : !!kind && n !== null && n !== 0 && (kind !== 'measure' || limit !== null) && (cap.trim() === '' || (capN !== null && capN !== 0))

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
    act(holding ? addStatHold(statId, { kind, id }) : addStatEffect(statId, { kind, id }, { trigger: chosen, amount: n!, threshold: limit ?? 0, cap: capN }))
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
                {!holding && <PointsCell key={e.amount} effect={e} />}
                <span className="flex min-w-0 flex-1 items-center" data-effect-text>
                  <span className="shrink-0 text-default">{name}</span>
                  {!holding && <><span className="shrink-0 whitespace-pre text-muted">{' · '}</span>
                  <RuleCell key={`${e.trigger}|${e.threshold}|${e.cap}`} effect={e} /></>}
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
          {groups.filter((g) => g.rows.length > 0 && (!holding || g.kind !== 'measure')).map((g) => (
            <optgroup key={g.kind} label={g.label}>
              {g.rows.map((r) => <option key={r.id} value={`${g.kind}:${r.id}`}>{r.title}</option>)}
            </optgroup>
          ))}
        </Select>
        {!holding && <>{triggers.length > 1 && (
          <Select aria-label={t('When')} value={chosen} onChange={(e) => setTrigger(e.target.value)} className="w-32" data-effect-trigger>
            {triggers.map((x) => <option key={x} value={x}>{triggerName(x)}</option>)}
          </Select>
        )}
        {kind === 'measure' && <Input aria-label={t('Threshold')} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder={t('Threshold')} className="w-24" data-effect-threshold />}
        <Input aria-label={t('Points')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="−1" className="w-20 flex-1 sm:flex-none" data-effect-new-amount />
        <Input aria-label={t('Daily cap (optional)')} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={t('Cap')} className="w-20 flex-1 sm:flex-none" data-effect-cap /></>}
        <Button type="submit" size="sm" variant="secondary" disabled={!ready} data-effect-add>{t('Add')}</Button>
      </form>
    </div>
  )
}
