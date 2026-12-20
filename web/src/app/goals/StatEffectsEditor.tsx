// What moves a stat, edited in place on its page (OpenSpec change stats, D2, D4):
// each effect's source, trigger and points, a measure's threshold and a daily cap.
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { isListedActivity } from '../../lib/activities'
import { removeEffect } from '../../lib/activityActions'
import { composing } from '../../lib/composeKey'
import { isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { addStatEffect, addStatHold, updateStatEffect, type StatSource } from '../../lib/statActions'
import type { Effect, Goal, Stat, Label, Measure, Project, Task } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { Button, ComboboxPanel, Icon, Input, SignedInput, Popover, Select, Tooltip, WINDOW_ABOVE } from '../../ui'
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

export function triggerName(trigger: string): string {
  switch (trigger) {
    case 'done': return t('done')
    case 'tiny': return t('tiny')
    case 'missed': return t('failed')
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
    // A breakdown's row for a level set by hand (fork change stat-set).
    case 'set': return t('Set by hand')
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
  return <SignedInput aria-label={t('Points')} value={text} onValueChange={setText} onBlur={save}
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
        <SignedInput aria-label={t('Threshold')} value={threshold} onValueChange={setThreshold} className="w-20" data-effect-rule-threshold />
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

  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const { tasks, projects, labels, measures } = sources
  const options = useMemo(() => {
    const groups: { label: string; kind: Kind; rows: { id: string; title: string }[] }[] = [
      { label: t('Activities'), kind: 'activity', rows: tasks.filter(isListedActivity) },
      { label: t('Habits'), kind: 'habit', rows: tasks.filter(isOpenHabit) },
      { label: t('Projects'), kind: 'project', rows: projects.filter((p) => !p.deleted_at).map((p) => ({ id: p.id, title: p.name })) },
      { label: t('Labels'), kind: 'label', rows: labels.filter((l) => !l.deleted_at).map((l) => ({ id: l.id, title: `#${l.name}` })) },
      { label: t('Measures'), kind: 'measure', rows: holding ? [] : measures.filter((m) => !m.deleted_at) },
      { label: t('Tasks'), kind: 'task', rows: tasks.filter((x) => !x.habit && !x.completed_at && !x.deleted_at && !x.series_id) },
    ]
    return groups.flatMap((g) => g.rows.map((r) => ({ key: `${g.kind}:${r.id}`, title: r.title, group: g.label })))
  }, [tasks, projects, labels, holding, measures])
  const emptyTitle = t('Choose what moves it…')
  const shown = options.find((x) => x.key === pick)?.title ?? emptyTitle
  const longList = options.length + 1 > WINDOW_ABOVE

  function add(e: FormEvent) {
    e.preventDefault()
    if (!ready || !kind) return
    act(holding ? addStatHold(statId, { kind, id }) : addStatEffect(statId, { kind, id }, { trigger: chosen, amount: n!, threshold: limit ?? 0, cap: capN }))
    setPick('')
    setAmount('')
    setThreshold('')
    setCap('')
  }
  const [removed, setRemoved] = useState<{ label: string; undoId: string } | null>(null)
  const remove = (e: Effect) => act(removeEffect(e.id).then((r) => {
    if (!r) return
    if (holding) showUndoToast(r.label, r.entry.id)
    else setRemoved({ label: r.label, undoId: r.entry.id })
  }))
  function restore(undoId: string) {
    act(undoBatch(undoId).then(() => {
      setRemoved((current) => current?.undoId === undoId ? null : current)
      anchor.current?.focus()
    }))
  }

  return (
    <div data-stat-effects>
      {removed && (
        <div className="mb-2 flex items-center gap-2 text-meta" key={removed.undoId}>
          <span role="status">{removed.label}</span>
          <Button type="button" size="sm" variant="secondary" autoFocus onClick={() => restore(removed.undoId)}>{t('Undo')}</Button>
        </div>
      )}
      {effects.length > 0 && (
        <ul className="mb-3 space-y-1">
          {effects.map((e) => {
            const name = sourceName(e, sources)
            return (
              <li key={e.id} className="flex items-center gap-3 text-meta" data-effect={e.id}>
                {!holding && <PointsCell key={e.amount} effect={e} />}
                <span className="flex min-w-0 flex-1 flex-col items-stretch sm:flex-row sm:items-center" data-effect-text>
                  <span className={holding ? 'shrink-0 text-default' : 'truncate text-default sm:max-w-1/2'}>{name}</span>
                  {!holding && <><span className="hidden shrink-0 whitespace-pre text-muted sm:inline">{' · '}</span>
                  <RuleCell key={`${e.trigger}|${e.threshold}|${e.cap}`} effect={e} /></>}
                </span>
                <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name })} onClick={() => remove(e)} data-effect-remove />
              </li>
            )
          })}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={add} data-stat-effect-form>
        <button ref={anchor} type="button" className="ui-input flex min-w-0 basis-full items-center gap-2 text-start sm:flex-1 sm:basis-48"
          aria-label={`${t('Source')}: ${shown}`} aria-haspopup="dialog" aria-expanded={open} data-effect-source onClick={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) } }}>
          <span className="min-w-0 flex-1 truncate">{shown}</span><Icon name="chevron-down" className="shrink-0 text-faint" />
        </button>
        <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Source')} align="start" width="sm:w-80" className="p-2">
          <ComboboxPanel label={t('Source')} placeholder={t('Find a source…')} source={options}
            emptySource={[{ key: '', title: emptyTitle, group: '' }, ...options]}
            getKey={(x) => x.key} getLabel={(x) => x.title} selected={[pick]}
            getAccessibleName={(x) => x.group ? `${x.title}, ${x.group}` : x.title}
            getGroup={longList ? undefined : (x) => x.group} getSecondary={longList ? (x) => x.group : undefined}
            onPick={(x) => { setPick(x.key); setTrigger('') }} onClose={() => setOpen(false)} />
        </Popover>
        {!holding && <>{triggers.length > 1 && (
          <Select aria-label={t('When')} value={chosen} onChange={(e) => setTrigger(e.target.value)} className="w-32" data-effect-trigger>
            {triggers.map((x) => <option key={x} value={x}>{triggerName(x)}</option>)}
          </Select>
        )}
        {kind === 'measure' && <SignedInput aria-label={t('Threshold')} value={threshold} onValueChange={setThreshold} placeholder={t('Threshold')} className="w-24" data-effect-threshold />}
        <SignedInput aria-label={t('Points')} value={amount} onValueChange={setAmount} placeholder="−1" className="w-20 flex-1 sm:flex-none" data-effect-new-amount />
        <Input aria-label={t('Daily cap (optional)')} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={t('Cap')} className="w-20 flex-1 sm:flex-none" data-effect-cap /></>}
        <Button type="submit" size="sm" variant="secondary" disabled={!ready} data-effect-add>{t('Add')}</Button>
      </form>
    </div>
  )
}
