import { isListedActivity } from '../../lib/activities'
import { HABIT_NUMBER_WEEKS, habitNumberMeasure, habitRef, numbersOf, parseHabitRef } from '../../lib/habitNumbers'
import { isAvoidHabit, isOpenHabit } from '../../lib/habits'
import { currentLocale, t } from '../../lib/i18n'
import { parseMeasure, shownAs } from '../../lib/measures'
import type { Stat } from '../../lib/types'
import { Field, Input, Select } from '../../ui'
import { habitNumberTitle } from './MeasuresTab'
import type { EffectSources } from './StatEffectsEditor'

export function measureInfo(id: string, sources?: EffectSources) {
  if (id.startsWith('activity:')) {
    const task = sources?.tasks.find((x) => x.id === id.slice(9) && isListedActivity(x))
    return task && { title: task.title, unit: task.habit_unit ?? '', format: 'number', places: 2, latest: true } as const
  }
  const ref = parseHabitRef(id)
  const task = sources?.tasks.find((h) => h.id === ref?.seriesId)
  if (ref && task) return { ...habitNumberMeasure(task, ref), title: habitNumberTitle(task.title, ref.number, ref.weeks), latest: true }
  const m = sources?.measures.find((x) => x.id === id && !x.deleted_at)
  return m && { ...shownAs(m), title: m.title, latest: m.kind === 'automatic' }
}

const field = (x?: number | null) => x == null ? '' : new Intl.NumberFormat(currentLocale(), { useGrouping: false, maximumFractionDigits: 16 }).format(x)
export function draftMeasure(s?: Stat | null) {
  return { id: s?.activity_id ? `activity:${s.activity_id}` : s?.measure_id ?? '', read: s?.read || 'estimate', fade: s?.fade || 'normal', zero: field(s?.zero), hundred: field(s?.hundred), floor: field(s?.floor),
    days: String(s?.window_days ?? 14), period: s?.rate_period ?? 'day', habit: s?.confirmation_habit_id ?? '' }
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
  if (d.id.startsWith('activity:')) {
    const days = Number(d.days)
    if (!Number.isInteger(days) || days < 1 || days > 3640 || zero === hundred) return null
    if (d.habit && !sources?.tasks.some((h) => h.id === d.habit && isOpenHabit(h) && !isAvoidHabit(h))) return null
    return { measure_id: null, activity_id: d.id.slice(9), zero, hundred, floor: null, window_days: days, rate_period: d.period, confirmation_habit_id: d.habit || null }
  }
  return { measure_id: d.id, activity_id: null, confirmation_habit_id: null, zero, hundred, floor, read: d.read, fade: d.fade }
}

export function StatMeasure({ sources, draft: d, set }: { sources?: EffectSources; draft: Draft; set: (d: Draft) => void }) {
  const m = measureInfo(d.id, sources)
  const goals = sources?.goals?.filter((g) => !g.deleted_at && !g.done_at && g.metric_measure_id === d.id) ?? []
  return <>
    <Field label={t('Measure')} hint={t('What the score reads: a measure, a habit’s number (streak, strength, rate or amount) or an activity’s logs.')}>
      <Select data-stat-measure value={d.id} onChange={(e) => set({ ...draftMeasure(), id: e.target.value })}>
        <option value="">{t('Choose a measure')}</option>
        {sources?.measures.filter((x) => !x.deleted_at).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        <optgroup label={t('Activities')}>
          {sources?.tasks.filter(isListedActivity).map((x) => <option key={x.id} value={`activity:${x.id}`}>{x.title}</option>)}
        </optgroup>
        {sources?.tasks.filter(isOpenHabit).map((h) => <optgroup key={h.id} label={h.title}>
          {numbersOf(h).flatMap((n) => n === 'rate' || n === 'amount'
            ? HABIT_NUMBER_WEEKS.map((w) => <option key={n+w} value={habitRef(h.id,n,w)}>{habitNumberTitle(h.title,n,w)}</option>)
            : [<option key={n} value={habitRef(h.id,n)}>{habitNumberTitle(h.title,n)}</option>])}
        </optgroup>)}
      </Select>
    </Field>
    {d.id.startsWith('activity:') && <>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('Last days')} hint={t('How many days of logs the average covers.')}><Input type="number" min={1} max={3640} required value={d.days} onChange={(e) => set({ ...d, days: e.target.value })} /></Field>
        <Field label={t('Average per')} hint={t('Day reads the daily average; Week multiplies it by seven.')}><Select data-stat-rate value={d.period} onChange={(e) => set({ ...d, period: e.target.value })}>
          <option value="day">{t('Day')}</option><option value="week">{t('Week')}</option>
        </Select></Field>
      </div>
      <Field label={t('Confirm days with')} hint={t('With a habit, only days marked Done count, as zero when nothing was logged; a Tiny check-in does not count. With No habit, finished days count, and today once you log it.')}><Select value={d.habit} onChange={(e) => set({ ...d, habit: e.target.value })}>
        <option value="">{t('No habit')}</option>
        {sources?.tasks.filter((h) => isOpenHabit(h) && !isAvoidHabit(h)).map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
      </Select></Field>
    </>}
    {m && !m.latest && <Field label={t('Read')} hint={t('Estimate starts at your latest reading and fades without a new one. 7-day average smooths your readings.')}>
      <Select value={d.read} onChange={(e) => set({ ...d, read: e.target.value })}>
        <option value="estimate">{t('Estimate')}</option><option value="average">{t('7-day average')}</option>
      </Select>
    </Field>}
    {goals.length > 0 && <Field label={t('From goal')} hint={t('Copies the goal’s start and target as zero and 100, and clears Floor so the estimate fades to zero. Later changes to the goal are not copied.')}>
      <Select key={d.id} data-stat-goal defaultValue="" onChange={(e) => {
        const g = goals.find((x) => x.id === e.target.value)
        if (g) set({ ...d, zero: field(g.metric_start), hundred: field(g.metric_target), floor: '' })
      }}>
        <option value="">{t('Copy range from goal')}</option>
        {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
      </Select>
    </Field>}
    {m && <div className="grid grid-cols-2 gap-3">
      <Field label={t('Zero')} hint={t('The reading that scores 0. If lower is better, this is the higher number.')}><Input data-stat-zero value={d.zero} placeholder={m.unit} onChange={(e) => set({ ...d, zero: e.target.value })} /></Field>
      <Field label={t('Hundred')} hint={t('The reading that scores 100. A reading past it scores above 100.')}><Input data-stat-hundred value={d.hundred} placeholder={m.unit} onChange={(e) => set({ ...d, hundred: e.target.value })} /></Field>
      {!m.latest && d.read === 'estimate' && <>
        <Field label={t('Floor')} hint={t('Where the estimate fades to without a new reading. Empty: the zero value.')}><Input value={d.floor} placeholder={d.zero} onChange={(e) => set({ ...d, floor: e.target.value })} /></Field>
        <Field label={t('Fade')} hint={t('How fast the estimate falls towards the floor after seven days without a reading or a holding action.')}><Select value={d.fade} onChange={(e) => set({ ...d, fade: e.target.value })}>
          <option value="slow">{t('Slow')}</option><option value="normal">{t('Normal')}</option><option value="fast">{t('Fast')}</option>
        </Select></Field>
      </>}
    </div>}
  </>
}
