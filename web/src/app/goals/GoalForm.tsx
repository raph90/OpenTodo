// Create / edit goal dialog (OpenSpec change goals): title, start & target dates,
// parent goal + counts_towards_parent, pinned_to_today, and optional metric config.
// The Average metric's settings and a window for linked-item goals (goal-average-metric D5).
import { useRef, useState, type FormEvent } from 'react'
import { averageSettings, isAverageGoal } from '../../lib/goalAverage'
import { createGoal, updateGoal, type GoalInput } from '../../lib/goalActions'
import { DURATION_UNIT } from '../../lib/goals'
import { habitGoal, isOpenHabit, measureUnit } from '../../lib/habits'
import { isActivity } from '../../lib/activities'
import { draftOf, GoalEffectsField, saveGoalEffects, type DraftEffect } from '../habits/activities/GoalEffectsField'
import { HABIT_NUMBER_WEEKS, habitNumberMeasure, habitRef, numbersOf, parseHabitRef } from '../../lib/habitNumbers'
import { t } from '../../lib/i18n'
import { createMeasure } from '../../lib/measureActions'
import { shownAs, statIdOf } from '../../lib/measures'
import type { Goal, GoalLink, GoalMetricEntry, Measure, Stat, Task, Effect } from '../../lib/types'
import { Button, CatalogueIcon, Dialog, DialogFooter, Field, IconPicker, Input, Menu, SegmentedControl, Select, Switch } from '../../ui'
import { act } from '../actionError'
import { DurationFields, durationValue } from './DurationFields'
import { habitNumberTitle } from './MeasuresTab'

function wholeMinutes(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - 60
}

/** The habits an Average goal can read: measured habits and amount habits, with the unit each gives. */
export function averageHabits(tasks: readonly Task[]): { task: Task; unit: string }[] {
  return tasks.filter((x) => x.habit && !isActivity(x) && !x.deleted_at && !x.series_id && !x.completed_at && (measureUnit(x) !== null || habitGoal(x) > 0))
    .map((task) => ({ task, unit: measureUnit(task) ?? task.habit_unit ?? '' }))
}

async function saveGoalChanges(goal: Goal, opened: GoalInput, input: GoalInput) {
  const before: GoalInput = { ...goal, ...opened }
  // Only Activities treats a missing fill as zero. Carry that displayed value to the new source.
  if (opened.metric_source === 'activities' && input.metric_source !== 'activities') before.metric_fill = goal.metric_fill
  const fields = Object.entries(input)
  const patch = Object.fromEntries(fields.filter(([key, value]) => value !== before[key as keyof GoalInput]))
  // Leaving a measure selects a unit even if it matches the draft or the goal before sync.
  if (opened.metric_measure_id && !opened.metric_source && (input.metric_source === 'activities' || input.metric_source === 'habit')) {
    patch.metric_unit = input.metric_unit
  }
  // Upgrade legacy averages on a metric edit or explicit resave, not on an unrelated edit (D4).
  const changed = Object.keys(patch)
  const legacy = isAverageGoal(goal) && (goal.metric_kind !== 'average' || !goal.metric_group)
  if (legacy && (!changed.length || changed.some((key) => key.startsWith('metric_')))) {
    for (const [key, value] of fields) {
      if (key.startsWith('metric_') && value !== goal[key as keyof Goal]) patch[key] = value
    }
  }
  if (Object.keys(patch).length) await updateGoal(goal.id, patch)
}

export function GoalForm({ goal: liveGoal, goals, today, links = [], entries = [], habits = [], measures = [], stats = [], effects = [], onClose }: { links?: readonly GoalLink[]; entries?: readonly GoalMetricEntry[]; effects?: readonly Effect[]; goal?: Goal | null; goals: readonly Goal[]; today: string; habits?: readonly Task[]; measures?: readonly Measure[]; stats?: readonly Stat[]; onClose: () => void }) {
  const [goal] = useState(liveGoal)
  const avg = goal ? averageSettings(goal) : null
  const [success, setSuccess] = useState(String(goal?.success_percent ?? ''))
  const [title, setTitle] = useState(goal?.title ?? '')
  const [icon, setPickedIcon] = useState(goal?.icon ?? null)
  const [startDate, setStartDate] = useState(goal ? goal.start_date ?? '' : today)
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [parentId, setParentId] = useState(goal?.parent_id ?? '')
  const [countsTowardsParent, setCountsTowardsParent] = useState(goal?.counts_towards_parent ?? false)
  const [weights, setWeights] = useState<Record<string, string>>({})
  const storedWeight = links.find((l) => !l.deleted_at && l.goal_id === parentId && l.target_kind === 'subgoal' && l.target_id === goal?.id)?.weight ?? 1
  const weight = weights[parentId] ?? String(storedWeight)
  const [pinnedToToday, setPinnedToToday] = useState(goal?.pinned_to_today ?? false)
  // Older averaging kinds open as Average, so saving writes the Average fields (D4).
  const [metricKind, setMetricKind] = useState(goal && isAverageGoal(goal) ? 'average' : goal?.metric_kind ?? '')
  const average = metricKind === 'average'
  const choices = averageHabits(habits)
  const [source, setSource] = useState<'entries' | 'habit' | 'activities'>(avg?.source ?? 'entries')
  const [habitId, setHabitId] = useState(avg?.habitId ?? '')
  // An Average goal "from activities" reads the effects chosen here (activities D6).
  const [effectsBefore] = useState(() => draftOf(goal?.id, effects))
  const [effectDraft, setEffectDraft] = useState<DraftEffect[]>(effectsBefore)
  const fromActivities = average && source === 'activities'
  const [group, setGroup] = useState<'day' | 'week'>(avg?.group ?? 'day')
  const [combine, setCombine] = useState<'sum' | 'mean'>(avg?.combine ?? 'mean')
  const [fill, setFill] = useState(avg?.fill == null ? '' : String(avg.fill))
  const [windowWeeks, setWindowWeeks] = useState(String((avg ? avg.windowWeeks : goal?.metric_window_weeks) || ''))
  const [direction, setDirection] = useState<'above' | 'below'>(avg?.direction ?? 'above')
  const fromHabit = average && source === 'habit'
  const [duration, setDuration] = useState(goal?.metric_unit === DURATION_UNIT)
  const [metricStart, setMetricStart] = useState(avg ? (avg.start || goal?.metric_start != null ? String(avg.start) : '') : goal?.metric_start != null ? String(goal.metric_start) : '')
  const [metricTarget, setMetricTarget] = useState(avg ? String(avg.target) : goal?.metric_target != null ? String(goal.metric_target) : '')
  const [metricUnit, setMetricUnit] = useState(duration ? 'min' : goal?.metric_unit ?? '')
  const form = useRef<HTMLFormElement>(null)
  const canChangeFormat = !entries.length || goal?.metric_unit === DURATION_UNIT || goal?.metric_unit === 'min'
  const compatible = wholeMinutes(Number(metricStart)) && wholeMinutes(Number(metricTarget)) && entries.every((item) => wholeMinutes(item.value))

  function changeFormat(next: boolean) {
    if (!next && form.current) {
      if (!form.current.reportValidity()) return
      const data = new FormData(form.current)
      setMetricStart(String(durationValue(data, 'start') ?? ''))
      setMetricTarget(String(durationValue(data, 'target') ?? ''))
    }
    setDuration(next)
  }
  const [error, setError] = useState<string | undefined>()
  // The number the goal reads (measures D3, D6): a measure, a habit's number, or a new measure made from this form.
  // A habit reference reads in its full form (habit:<id>:rate:4), so its option is selected.
  const [measureRef, setMeasureRef] = useState(() => {
    const ref = goal?.metric_measure_id ?? ''
    const parsed = parseHabitRef(ref)
    return parsed ? habitRef(parsed.seriesId, parsed.number, parsed.weeks) : ref
  })
  const liveMeasures = measures.filter((m) => !m.deleted_at)
  const chosenMeasure = liveMeasures.find((m) => m.id === measureRef)
  const chosenHabit = parseHabitRef(measureRef)
  // An Average goal on its own values reads a measure too; a habit's numbers only feed the other kinds.
  const measurePicker = !!metricKind && (!average || source === 'entries')
  const statId = measurePicker ? statIdOf(measureRef) : undefined
  const chosenSeries = chosenHabit ? habits.find((h) => h.id === chosenHabit.seriesId) : undefined
  const picked = measurePicker && (!!statId || !!chosenMeasure || (!average && !!chosenSeries))
  // A chosen measure brings its own unit and format, as it shows them (D6): an automatic source's, a habit number's.
  const pickedAs = statId ? { format: 'number', unit: '' } : chosenMeasure ? shownAs(chosenMeasure) : chosenSeries && chosenHabit ? habitNumberMeasure(chosenSeries, chosenHabit) : null
  const timeFormat = picked ? pickedAs?.format === 'duration' : duration

  function draft(time: FormData | null = null): GoalInput {
    const weeks = Math.max(0, Math.floor(Number(windowWeeks) || 0))
    const habitUnit = choices.find((c) => c.task.id === habitId)?.unit ?? ''
    const value = Number(weight)
    return {
      title: title.trim(),
      icon,
      success_percent: success === '' ? null : Number(success),
      start_date: startDate || null,
      target_date: targetDate || null,
      parent_id: parentId || null,
      counts_towards_parent: parentId ? countsTowardsParent : false,
      ...(parentId && countsTowardsParent && value !== storedWeight && Number.isSafeInteger(value) && value > 0 ? { relationshipWeight: { parentId, weight: value } } : {}),
      pinned_to_today: pinnedToToday,
      metric_kind: metricKind,
      metric_start: time ? durationValue(time, 'start') : metricKind && metricStart !== '' ? Number(metricStart) : null,
      metric_target: time ? durationValue(time, 'target') : metricKind && metricTarget !== '' ? Number(metricTarget) : null,
      metric_unit: picked && pickedAs ? (pickedAs.format === 'duration' ? DURATION_UNIT : pickedAs.unit)
        : fromHabit ? habitUnit : metricKind && timeFormat ? DURATION_UNIT : metricKind ? metricUnit : '',
      ...(measurePicker && measureRef ? { metric_measure_id: measureRef } : statIdOf(goal?.metric_measure_id) ? { metric_measure_id: null } : {}),
      // A window for a goal measured by linked items, or an Average goal's (D3, D5).
      metric_window_weeks: !metricKind || average ? weeks : goal?.metric_window_weeks ?? 0,
      ...(average ? {
        metric_source: source === 'habit' || source === 'activities' ? source : '', metric_habit_id: fromHabit ? habitId : null,
        metric_group: statId ? 'day' : group, metric_combine: statId ? 'mean' : combine, metric_fill: statId || fill === '' ? null : Number(fill),
        metric_direction: direction,
      } : goal && isAverageGoal(goal) ? { metric_group: '', metric_source: '', metric_habit_id: null } : {}),
    }
  }
  // Compare the form's defaults, not the live row: sync can change it while the dialog is open.
  const [opened] = useState(draft)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!title.trim()) return
    if (startDate && targetDate && targetDate < startDate) {
      setError(t('Target date must be on or after start date.'))
      return
    }
    const time = metricKind && timeFormat && !fromHabit ? new FormData(e.currentTarget) : null
    const payload = draft(time)
    const { metric_start: start = null, metric_target: target = null } = payload
    if (statId && target === null) return setError(t('Enter a target score.'))
    if (average && direction === 'below' && (start === null || target === null || start <= target)) {
      setError(t('For Below, set a start above the target.'))
      return
    }
    // The score runs from start to target, so At or above needs a start at or below the target.
    if (average && direction === 'above' && target !== null && (start ?? 0) > target) {
      setError(t('For At or above, set a start below the target.'))
      return
    }
    if (fromHabit && !habitId) {
      setError(t('Choose a habit.'))
      return
    }
    act((async () => {
      if (measurePicker && !measureRef && (!goal || !!goal.metric_measure_id)) {
        // A new goal with its own unit gets a measure of that name (measures D3), better
        // in the goal's direction: a target under the start means lower is better.
        const down = average ? direction === 'below' : start !== null && target !== null && target < start
        payload.metric_measure_id = await createMeasure({ title: payload.title, unit: time ? '' : metricUnit, kind: metricKind === 'total' ? 'counted' : 'read', format: time ? 'duration' : 'number', places: 1, direction: down ? 'down' : 'up' })
      }
      const id = goal ? goal.id : await createGoal(payload)
      if (goal) await saveGoalChanges(goal, opened, payload)
      if (fromActivities) await saveGoalEffects(id, effectDraft, effectsBefore)
      onClose()
    })())
  }

  const parents = goals.filter((g) => !g.deleted_at && g.id !== goal?.id)

  return (
    <Dialog title={goal ? t('Edit goal') : t('New goal')} onClose={onClose} testId="goal-form">
      <form ref={form} className="space-y-4" onSubmit={submit} data-goal-form>
        <GoalTitleField title={title} setTitle={setTitle} icon={icon} setPickedIcon={setPickedIcon} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Start date')}><Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setError(undefined) }} data-goal-start /></Field>
          <Field label={t('Target date')} error={error}><Input type="date" value={targetDate} onChange={(e) => { setTargetDate(e.target.value); setError(undefined) }} data-goal-target /></Field>
        </div>
        {parents.length > 0 && (
          <Field label={t('Parent goal')}>
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)} data-goal-parent>
              <option value="">{t('None')}</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </Select>
          </Field>
        )}
        {parentId && (
          <Switch checked={countsTowardsParent} onChange={setCountsTowardsParent} label={t('Counts towards parent')} />
        )}
        {parentId && countsTowardsParent && (
          <Field label={t('Weight')}><Input type="number" min={1} step={1} value={weight} required onChange={(e) => setWeights({ ...weights, [parentId]: e.target.value })} className="w-20" data-goal-weight /></Field>
        )}
        <Switch checked={pinnedToToday} onChange={setPinnedToToday} label={t('Pin tracker to Today')} />
        {!metricKind && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Success target (%)')}>
              <Input type="number" inputMode="numeric" min={1} max={100} step={1} placeholder="100"
                value={success} onChange={(e) => setSuccess(e.target.value)} data-goal-success />
            </Field>
            <WindowField value={windowWeeks} onChange={setWindowWeeks} />
          </div>
        )}
        <ProgressField metricKind={metricKind} onChange={(next) => {
          if (next === 'total' && statIdOf(measureRef)) setMeasureRef(liveMeasures.find((m) => m.id === goal?.metric_measure_id)?.id ?? '')
          setMetricKind(next)
          setError(undefined)
        }} />
        {average && (
          <div className="space-y-3" data-goal-average>
            <SegmentedControl label={t('Values')} value={source} onChange={(v) => { setSource(v); setError(undefined) }}
              options={[{ id: 'entries', label: t('Measure or stat') }, { id: 'habit', label: t('Habit') }, { id: 'activities', label: t('Activities') }]} />
            {fromActivities && <GoalEffectsField tasks={habits} value={effectDraft} onChange={setEffectDraft} />}
            {fromHabit && (
              <Field label={t('Habit')} error={error && !habitId ? error : undefined}>
                <Select value={habitId} onChange={(e) => { setHabitId(e.target.value); setError(undefined) }} data-goal-habit>
                  <option value="">{t('Choose…')}</option>
                  {choices.map((c) => <option key={c.task.id} value={c.task.id}>{c.unit ? `${c.task.title} (${c.unit})` : c.task.title}</option>)}
                </Select>
              </Field>
            )}
          </div>
        )}
        {measurePicker && <SourceField goal={goal} measures={liveMeasures} stats={stats} habits={habits} metricKind={metricKind}
          measureRef={measureRef} onChange={(value) => { setMeasureRef(value); setError(undefined) }} />}
        {average && (
          <div className="space-y-3">
            {statId ? <WindowField value={windowWeeks} onChange={setWindowWeeks} /> : (
              <>
                <div className="flex flex-wrap gap-3">
                  <Field label={t('Per')} hint={t('Group values by day or week, then average the results.')}>
                    <SegmentedControl label={t('Per')} value={group} onChange={setGroup} options={[{ id: 'day', label: t('Day') }, { id: 'week', label: t('Week') }]} />
                  </Field>
                  <Field label={t('Within each')} hint={t('Total adds the values in each day or week. Average divides that total by the number of values.')}>
                    <SegmentedControl label={t('Within each')} value={combine} onChange={setCombine} options={[{ id: 'sum', label: t('Total') }, { id: 'mean', label: t('Average') }]} />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('If nothing is logged')}>
                    <Input type="number" step="any" value={fill} onChange={(e) => setFill(e.target.value)} placeholder={t('Skip')} data-goal-fill />
                  </Field>
                  <WindowField value={windowWeeks} onChange={setWindowWeeks} />
                </div>
              </>
            )}
            <Field label={t('Success when the average is')}>
              <SegmentedControl label={t('Success when the average is')} value={direction} onChange={(v) => { setDirection(v); setError(undefined) }}
                options={[{ id: 'above', label: t('At or above') }, { id: 'below', label: t('At or below') }]} />
            </Field>
          </div>
        )}
        {metricKind && (
          <>
            {!fromHabit && !picked && canChangeFormat && <Switch checked={duration} disabled={!duration && !compatible} onChange={changeFormat} label={t('Hours and minutes')} />}
            {timeFormat && !fromHabit ? (
              <div className="flex flex-wrap gap-3">
                <div>
                  <div className="mb-1 text-meta text-muted">{t('Start')}</div>
                  <DurationFields name="start" label={t('Start')} value={metricStart === '' ? null : Number(metricStart)} />
                </div>
                <div>
                  <div className="mb-1 text-meta text-muted">{t('Target')}</div>
                  <DurationFields name="target" label={t('Target')} value={metricTarget === '' ? null : Number(metricTarget)} />
                </div>
              </div>
            ) : (
              <div className={`grid ${fromHabit || picked ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                <Field label={t('Start')} error={average && error && error !== t('Choose a habit.') ? error : undefined}><Input type="number" step="any" value={metricStart} onChange={(e) => { setMetricStart(e.target.value); setError(undefined) }} placeholder="0" data-goal-metric-start /></Field>
                <Field label={t('Target')}><Input type="number" step="any" value={metricTarget} onChange={(e) => setMetricTarget(e.target.value)} data-goal-metric-target /></Field>
                {!fromHabit && !picked && <Field label={t('Unit')}><Input pattern="(?!h:mm$).*" value={metricUnit} maxLength={40} onChange={(e) => setMetricUnit(e.target.value)} placeholder="kg" /></Field>}
              </div>
            )}
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim()} data-goal-save>{goal ? t('Save') : t('Create goal')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

/** Since start (empty), or the last N weeks (D3, D5). */
function WindowField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label={t('Last weeks')}>
      <Input type="number" inputMode="numeric" min={1} max={520} step={1} value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('Since start')} data-goal-window />
    </Field>
  )
}

function ProgressField({ metricKind, onChange }: { metricKind: string; onChange: (value: string) => void }) {
  return (
    <Field label={t('Progress')}>
      <Select value={metricKind} onChange={(e) => onChange(e.target.value)} data-goal-metric-kind>
        <option value="">{t('Linked items')}</option>
        <option value="total">{t('Total (adds up)')}</option>
        <option value="milestone">{t('Reach a target')}</option>
        <option value="latest">{t('Latest value')}</option>
        <option value="average">{t('Average')}</option>
      </Select>
    </Field>
  )
}

function SourceField({ goal, measures: liveMeasures, stats, habits, metricKind, measureRef, onChange }: {
  goal?: Goal | null
  measures: readonly Measure[]
  stats: readonly Stat[]
  habits: readonly Task[]
  metricKind: string
  measureRef: string
  onChange: (value: string) => void
}) {
  const statId = statIdOf(measureRef)
  const liveStats = stats.filter((s) => !s.deleted_at)
  const numberHabits = habits.filter((h) => isOpenHabit(h) && !h.deleted_at)
  return (
    <Field label={t('Source')}>
      <Select value={measureRef} onChange={(e) => onChange(e.target.value)} data-goal-measure>
        {/* A goal already on a measure keeps one: its own entries became that measure's readings (D3). */}
        {(!measureRef || !goal?.metric_measure_id || statIdOf(goal.metric_measure_id)) && <option value="">{goal && !goal.metric_measure_id ? t('Its own entries') : t('New measure')}</option>}
        {liveMeasures.length > 0 && (
          <optgroup label={t('Measures')}>
            {liveMeasures.map((m) => <option key={m.id} value={m.id}>{m.unit ? `${m.title} (${m.unit})` : m.title}</option>)}
          </optgroup>
        )}
        {statId && !liveStats.some((s) => s.id === statId) && <option value={measureRef}>{t('Stat unavailable')}</option>}
        {metricKind !== 'total' && liveStats.length > 0 && (
          <optgroup label={t('Stats')}>
            {liveStats.map((s) => <option key={s.id} value={`stat:${s.id}`}>{s.title}</option>)}
          </optgroup>
        )}
        {metricKind !== 'average' && numberHabits.map((h) => (
          <optgroup key={h.id} label={h.title}>
            {numbersOf(h).flatMap((n) => n === 'rate' || n === 'amount'
              ? HABIT_NUMBER_WEEKS.map((w) => <option key={`${n}:${w}`} value={habitRef(h.id, n, w)}>{habitNumberTitle(h.title, n, w)}</option>)
              : [<option key={n} value={habitRef(h.id, n)}>{habitNumberTitle(h.title, n)}</option>])}
          </optgroup>
        ))}
      </Select>
    </Field>
  )
}

function GoalTitleField({ title, setTitle, icon, setPickedIcon }: {
  title: string; setTitle: (title: string) => void; icon: string | null; setPickedIcon: (icon: string | null) => void
}) {
  return (
    <Field label={t('Title')}>
      <div className="flex items-center gap-2">
        <Menu kind="dialog" label={t('Choose icon')} align="start" className="p-1 in-data-[overlay=sheet]:px-2" triggerClassName="ui-btn ui-btn--secondary ui-btn--md"
          trigger={<CatalogueIcon name={icon} fallback={t('Choose icon')} />}>
          {(close) => <IconPicker value={icon} onClose={close} onPick={(name) => { setPickedIcon(name); close() }} />}
        </Menu>
        <Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} className="min-w-0 flex-1" data-goal-title />
      </div>
    </Field>
  )
}
