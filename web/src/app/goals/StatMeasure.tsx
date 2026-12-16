import { HABIT_NUMBER_WEEKS, habitNumberMeasure, habitRef, numbersOf, parseHabitRef } from '../../lib/habitNumbers'
import { isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { parseMeasure, shownAs } from '../../lib/measures'
import type { Stat } from '../../lib/types'
import { Field, Input, Select } from '../../ui'
import { habitNumberTitle } from './MeasuresTab'
import type { EffectSources } from './StatEffectsEditor'

export function measureInfo(id: string, sources?: EffectSources) {
  const ref = parseHabitRef(id)
  const task = sources?.tasks.find((h) => h.id === ref?.seriesId)
  if (ref && task) return { ...habitNumberMeasure(task, ref), title: habitNumberTitle(task.title, ref.number, ref.weeks), latest: true }
  const m = sources?.measures.find((x) => x.id === id && !x.deleted_at)
  return m && { ...shownAs(m), title: m.title, latest: m.kind === 'automatic' }
}

const field = (x?: number | null) => x == null ? '' : new Intl.NumberFormat(currentLocale(), { useGrouping: false, maximumFractionDigits: 16 }).format(x)
export function draftMeasure(s?: Stat | null) {
  return { id: s?.measure_id ?? '', read: s?.read || 'estimate', fade: s?.fade || 'normal', zero: field(s?.zero), hundred: field(s?.hundred), floor: field(s?.floor) }
}
type Draft = ReturnType<typeof draftMeasure>

export function measuredInput(d: Draft, sources?: EffectSources) {
  const m = measureInfo(d.id, sources)
  if (!m) return null
  const parse = (s: string) => parseMeasure(m, s, currentLocale())
  const zero = parse(d.zero), hundred = parse(d.hundred)
  const estimate = !m.latest && d.read === 'estimate'
  const floor = estimate ? parse(d.floor) : null
  if (zero === null || hundred === null || (estimate && d.floor.trim() && floor === null)) return null
  return { measure_id: d.id, zero, hundred, floor, read: d.read, fade: d.fade }
}

export function StatMeasure({ sources, draft: d, set }: { sources?: EffectSources; draft: Draft; set: (d: Draft) => void }) {
  const m = measureInfo(d.id, sources)
  const goals = sources?.goals?.filter((g) => !g.deleted_at && !g.done_at && g.metric_measure_id === d.id) ?? []
  return <>
    <Field label={t('Measure')}>
      <Select data-stat-measure value={d.id} onChange={(e) => set({ ...draftMeasure(), id: e.target.value })}>
        <option value="">{t('Choose a measure')}</option>
        {sources?.measures.filter((x) => !x.deleted_at).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        {sources?.tasks.filter(isOpenHabit).map((h) => <optgroup key={h.id} label={h.title}>
          {numbersOf(h).flatMap((n) => n === 'rate' || n === 'amount'
            ? HABIT_NUMBER_WEEKS.map((w) => <option key={n+w} value={habitRef(h.id,n,w)}>{habitNumberTitle(h.title,n,w)}</option>)
            : [<option key={n} value={habitRef(h.id,n)}>{habitNumberTitle(h.title,n)}</option>])}
        </optgroup>)}
      </Select>
    </Field>
    {m && !m.latest && <Field label={t('Read')}>
      <Select value={d.read} onChange={(e) => set({ ...d, read: e.target.value })}>
        <option value="estimate">{t('Estimate')}</option><option value="average">{t('7-day average')}</option>
      </Select>
    </Field>}
    {goals.length > 0 && <Field label={t('From goal')}>
      <Select key={d.id} data-stat-goal defaultValue="" onChange={(e) => {
        const g = goals.find((x) => x.id === e.target.value)
        if (g) set({ ...d, zero: field(g.metric_start), hundred: field(g.metric_target), floor: '' })
      }}>
        <option value="">{t('Copy range from goal')}</option>
        {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
      </Select>
    </Field>}
    {m && <div className="grid grid-cols-2 gap-3">
      <Field label={t('Zero')}><Input data-stat-zero value={d.zero} placeholder={m.unit} onChange={(e) => set({ ...d, zero: e.target.value })} /></Field>
      <Field label={t('Hundred')}><Input data-stat-hundred value={d.hundred} placeholder={m.unit} onChange={(e) => set({ ...d, hundred: e.target.value })} /></Field>
      {!m.latest && d.read === 'estimate' && <>
        <Field label={t('Floor')}><Input value={d.floor} placeholder={d.zero} onChange={(e) => set({ ...d, floor: e.target.value })} /></Field>
        <Field label={t('Fade')}><Select value={d.fade} onChange={(e) => set({ ...d, fade: e.target.value })}>
          <option value="slow">{t('Slow')}</option><option value="normal">{t('Normal')}</option><option value="fast">{t('Fast')}</option>
        </Select></Field>
      </>}
    </div>}
  </>
}
