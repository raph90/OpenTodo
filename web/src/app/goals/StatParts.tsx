import { useState } from 'react'
import { removeEffect } from '../../lib/activityActions'
import { daysBetweenISO, formatShort } from '../../lib/dates'
import { currentLocale, t } from '../../lib/i18n'
import { formatMeasure } from '../../lib/measures'
import { addStatMember, setStatMemberWeight } from '../../lib/statActions'
import { wouldLoop } from '../../lib/statComposite'
import { apportion } from '../../lib/apportion'
import { periodChange } from '../../lib/statPeriod'
import type { Effect } from '../../lib/types'
import { Button, Icon, Input, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { readSigned } from '../habits/activities/readSigned'
import { sourceName, type EffectSources } from './StatEffectsEditor'
import { measureInfo } from './StatMeasure'
import type { StatView } from './useStatsModel'
import { StatBreakdown, type StatPeriod } from './StatBreakdown'
import { navigate } from '../router'

type Props = { view: StatView; sources: EffectSources }
const signed = (n: number) => new Intl.NumberFormat(currentLocale(), { signDisplay: 'always', maximumFractionDigits: 1 }).format(n)

export function BreakdownLine({ view, sources, expanded }: Props & { expanded?: boolean }) {
  const b = view.breakdown
  if (!b) return null
  // Every action to tenths, adding up with the drift to the change (stat-no-other): nothing left over to call Other.
  const joined = b.joined ?? 0
  const shown = apportion([...b.parts.map((p) => p.points), b.drift, joined], Math.round(b.change * 10) / 10)
  const joinedShown = shown.pop()!
  const drift = shown.pop()!
  // Every action keeps its place, even one whose share rounds to nothing.
  const lines = b.parts.map((p, i) => ({ p, points: shown[i] || (p.points < 0 ? -0 : 0) })).filter((x) => x.p.points).map(({ p, points }) => {
    const name = p.kind === 'measure' ? measureInfo(p.source, sources)?.title ?? t('Deleted') : sourceName({ source_kind: p.kind, source_id: p.source }, sources)
    const member = p.stat !== view.stat.id && sources.stats?.find((s) => s.id === p.stat)
    return name + (p.count > 1 ? ` ×${p.count}` : '') + (member ? ' (' + member.title + ')' : '') + ' ' + signed(points)
  })
  if (drift) lines.push(t('Drift {points}', { points: signed(drift) }))
  if (joinedShown) lines.push(t('New members {points}', { points: signed(joinedShown) }))
  if (expanded && !lines.length) lines.push(view.summary.level === null ? t('No reading') : t('No change'))
  return lines.length ? <p className="mb-3 text-meta text-muted" data-stat-breakdown>{lines.join(' · ')}</p> : null
}

function age(days: number) {
  if (!days) return t('Today')
  if (days === 1) return t('Yesterday')
  if (days < 7) return t('{n} days ago', { n: days })
  if (days < 14) return t('1 week ago')
  return t('{n} weeks ago', { n: Math.floor(days / 7) })
}

function readingValue(m: NonNullable<ReturnType<typeof measureInfo>>, value: number) {
  return formatMeasure(Number.isInteger(value) ? { ...m, places: 0 } : m, value, currentLocale())
}

export function Reading({ view, sources, today }: Props & { today: string }) {
  if (view.stat.activity_id && view.measured) {
    const activity = measureInfo(`activity:${view.stat.activity_id}`, sources)
    const value = view.measured.value
    const rate = activity && value !== null ? readingValue(activity, value) : null
    return <p data-stat-coverage className="mb-3 text-body text-default">
      {rate && (view.stat.rate_period === 'week' ? t('{rate} per week', { rate }) : t('{rate} per day', { rate }))}
      {rate && ' · '}{t('{included} of {total} days counted', { included: view.measured.includedDays ?? 0, total: view.stat.window_days ?? 14 })}
    </p>
  }
  const m = measureInfo(view.stat.measure_id ?? '', sources)
  const s = view.measured
  if (!m || !s || s.value === null) return null
  const value = readingValue(m, s.value)
  return <p className="mb-3 text-body text-default" data-stat-estimate>
    {s.testedOn && s.tested !== null
      ? t('{name} ≈ {value} (tested {test}, {age})', { name: m.title, value, test: readingValue(m,s.tested), age: age(daysBetweenISO(s.testedOn,today)) })
      : t('{name} · {value}', { name: m.title, value })}
  </p>
}

export function ReadingHistory({ view, sources }: Props) {
  const m = measureInfo(view.stat.measure_id ?? '', sources)
  const s = view.measured
  if (!s || !m || (!s.moved.length && !s.drift)) return null
  const fmt = (v: number) => readingValue(m,v)
  return <section className="mb-6">
    <h2 className="mb-2 text-meta font-medium text-muted">{t('What moved it')}</h2>
    <ul className="space-y-2 text-meta text-default" data-stat-moved>
      {s.moved.map((d) => <li key={d.date} className="flex gap-3">
        <span className="text-muted">{formatShort(d.date)}</span>
        <span className="flex-1">{d.kind === 'reading' ? m.title : view.effects.filter((e) => d.holders.includes(e.id)).map((e) => sourceName(e,sources)).join(', ')}</span>
        <span>{d.kind === 'regain' ? t('Regained {value}', { value: fmt(d.value) }) : s.read === 'estimate' ? t('Tested {value}', { value: fmt(d.value) }) : fmt(d.value)}</span>
      </li>)}
      {!!s.drift && <li data-stat-drift className="flex justify-between text-muted">
        {t('Fading towards {baseline}', { baseline: fmt(view.stat.floor ?? view.stat.zero ?? 0) })}<span>{signed(s.drift)}</span>
      </li>}
    </ul>
  </section>
}

export function scoreText(level: number | null | undefined) {
  return level == null ? t('No reading') : Math.round(level)
}

export function Members({ view, stats, sources, effects, period, today }: Props & { stats: readonly StatView[]; effects: readonly Effect[]; period?: StatPeriod; today?: string }) {
  const [id, pick] = useState('')
  const [weight, edit] = useState('1')
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const flip = (key: string) => setUnfolded((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const n = readSigned(weight)
  const links = view.effects
  const byId = new Map(stats.map((v) => [v.stat.id, v]))
  const sum = links.reduce((total,e) => total + e.weight!,0)
  const choices = sources.stats?.filter((s) => !links.some((e) => e.source_id === s.id) && !wouldLoop(view.stat.id,s.id,effects))
  return <section className="mb-6 space-y-3">
    <h2 className="text-meta font-medium text-muted">{t('Made of')}</h2>
    {links.map((e) => {
      const member = byId.get(e.source_id)
      const name = member?.stat.title ?? t('Deleted')
      const key = e.source_id
      return <div key={e.id}>
      <div className="flex items-center gap-3 text-body" data-member={e.source_id}>
        <span className="flex min-w-0 flex-1 items-center gap-1">
          {/* A composite listing itself (a synced loop) does not unfold into itself. */}
          <FoldButton member={e.source_id === view.stat.id ? undefined : member} open={unfolded.has(key)} onFlip={() => flip(key)} />
          <MemberName member={member} name={name} />
          <span className="shrink-0 tabular-nums">{scoreText(member?.summary.level)}</span>
        </span>
        {period && today && <MemberChange member={member} views={byId} period={period} today={today} />}
        <span className="text-muted">{new Intl.NumberFormat(currentLocale(), { style: 'percent', maximumFractionDigits: 1 }).format(e.weight! / sum)}</span>
        <Input key={e.weight} className="w-20" aria-label={t('Weight of {name}', { name })} defaultValue={String(e.weight)} inputMode="decimal" onBlur={(event) => {
          const v = readSigned(event.target.value)
          if (v && v > 0 && v !== e.weight) act(setStatMemberWeight(e.id,v))
          else event.target.value = String(e.weight)
        }} />
        <Button size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name })} onClick={() => act(removeEffect(e.id).then((r) => { if (r) showUndoToast(r.label,r.entry.id) }))} />
      </div>
      {member && e.source_id !== view.stat.id && unfolded.has(key) && period && today &&
        <Unfolded member={member} path={[view.stat.id, key]} views={byId} stats={stats} effects={effects} sources={sources} period={period} today={today} unfolded={unfolded} flip={flip} />}
      </div>
    })}
    <form className="flex gap-2" onSubmit={(event) => {
      event.preventDefault()
      if (id && n && n > 0) act(addStatMember(view.stat.id,id,n).then(() => { pick(''); edit('1') }))
    }}>
      <Select className="min-w-0 flex-1" aria-label={t('Member')} value={id} onChange={(e) => pick(e.target.value)}>
        <option value="">{t('Choose a stat')}</option>
        {choices?.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
      </Select>
      <Input className="w-20" aria-label={t('Weight')} value={weight} onChange={(e) => edit(e.target.value)} inputMode="decimal" />
      <Button type="submit" size="sm" disabled={!id || !n || n <= 0}>{t('Add')}</Button>
    </form>
  </section>
}

/** A member's change over the page's period (stat-page-periods): "+3", "−2", or a dash when it did not move or has no level. */
function MemberChange({ member, views, period, today }: { member: StatView | undefined; views: ReadonlyMap<string, StatView>; period: StatPeriod; today: string }) {
  const change = member ? periodChange(member, views, period.range, today) : null
  const n = change === null ? 0 : Math.round(change)
  const text = new Intl.NumberFormat(currentLocale(), { signDisplay: 'exceptZero', maximumFractionDigits: 0 }).format(n).replace('-', '−')
  return <span className={`w-12 shrink-0 text-end tabular-nums ${n > 0 ? 'text-success' : n < 0 ? 'text-danger' : 'text-muted'}`} data-member-change={n}>{change === null || n === 0 ? '–' : text}</span>
}

/** A member's chevron (stat-parts-unfold): composites unfold to their members, other stats to their breakdown. */
function FoldButton({ member, open, onFlip }: { member: StatView | undefined; open: boolean; onFlip: () => void }) {
  if (!member) return <span className="w-8 shrink-0" aria-hidden />
  return <button type="button" className="flex size-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-hover pointer-coarse:size-11"
    aria-label={t('Parts of {name}', { name: member.stat.title })} aria-expanded={open} data-unfold-member={member.stat.id} onClick={onFlip}>
    <Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="rtl:-scale-x-100" />
  </button>
}

/** A member's name opens its page. */
function MemberName({ member, name }: { member: StatView | undefined; name: string }) {
  if (!member) return <span className="truncate">{name}</span>
  return <button type="button" className="min-w-0 truncate rounded-control text-start text-default hover:underline" data-open-member={member.stat.id}
    onClick={() => navigate({ view: 'goals', tab: 'stats', stat: member.stat.id })}>{name}</button>
}

interface UnfoldProps {
  path: readonly string[]
  views: ReadonlyMap<string, StatView>
  stats: readonly StatView[]
  effects: readonly Effect[]
  sources: EffectSources
  period: StatPeriod
  today: string
  unfolded: ReadonlySet<string>
  flip: (key: string) => void
}

/** What an unfolded member shows: a composite's own members, each unfolding in turn, or the breakdown of what moved it over the page's period. */
function Unfolded({ member, ...props }: UnfoldProps & { member: StatView }) {
  const { path, views, period, today, unfolded, flip } = props
  // Indented for the first three levels only, as on the Stats tab, so deep chains keep their width.
  const indent = path.length <= 4
  if (member.stat.kind !== 'composite') {
    return <div className={`mt-2 ${indent ? 'ms-9' : ''}`} data-member-parts={member.stat.id}><StatBreakdown view={member} stats={props.stats} effects={props.effects} sources={props.sources} today={today} period={period} heading={false} /></div>
  }
  const links = member.effects
  const sum = links.reduce((total, e) => total + (e.weight ?? 0), 0)
  return <ul className={`mt-2 space-y-2 ${indent ? 'ms-9 border-s border-soft ps-3' : ''}`} data-member-parts={member.stat.id}>
    {links.map((e) => {
      const child = views.get(e.source_id)
      const name = child?.stat.title ?? t('Deleted')
      const key = [...path, e.source_id].join('/')
      // A member already above this one (a synced loop) does not unfold again.
      const loops = path.includes(e.source_id)
      return <li key={e.id}>
        <div className="flex items-center gap-3 text-body" data-member={e.source_id}>
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <FoldButton member={loops ? undefined : child} open={unfolded.has(key)} onFlip={() => flip(key)} />
            <MemberName member={child} name={name} />
            <span className="shrink-0 tabular-nums">{scoreText(child?.summary.level)}</span>
          </span>
          <MemberChange member={child} views={views} period={period} today={today} />
          {sum > 0 && <span className="text-muted">{new Intl.NumberFormat(currentLocale(), { style: 'percent', maximumFractionDigits: 1 }).format((e.weight ?? 0) / sum)}</span>}
        </div>
        {child && !loops && unfolded.has(key) && <Unfolded {...props} member={child} path={[...path, e.source_id]} />}
      </li>
    })}
  </ul>
}
