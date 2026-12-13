// Create / edit goal dialog (OpenSpec change goals): title, start & target dates,
// parent goal + counts_towards_parent, pinned_to_today, and optional metric config.
import { useRef, useState, type FormEvent } from 'react'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { DURATION_UNIT } from '../../lib/goals'
import { t } from '../../lib/i18n'
import type { Goal, GoalMetricEntry } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, Select, Switch } from '../../ui'
import { act } from '../actionError'
import { DurationFields, durationValue } from './DurationFields'

function wholeMinutes(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - 60
}

export function GoalForm({ goal, goals, today, entries = [], onClose }: { entries?: readonly GoalMetricEntry[]; goal?: Goal | null; goals: readonly Goal[]; today: string; onClose: () => void }) {
  const [success, setSuccess] = useState(String(goal?.success_percent ?? ''))
  const [title, setTitle] = useState(goal?.title ?? '')
  const [startDate, setStartDate] = useState(goal?.start_date ?? today)
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [parentId, setParentId] = useState(goal?.parent_id ?? '')
  const [countsTowardsParent, setCountsTowardsParent] = useState(goal?.counts_towards_parent ?? false)
  const [pinnedToToday, setPinnedToToday] = useState(goal?.pinned_to_today ?? false)
  const [metricKind, setMetricKind] = useState(goal?.metric_kind ?? '')
  const daily = metricKind === 'daily_rating'
  const [baseline, setBaseline] = useState(String(goal?.metric_kind === 'daily_rating' ? goal.metric_start ?? 5 : 5))
  const [duration, setDuration] = useState(goal?.metric_unit === DURATION_UNIT)
  const [metricStart, setMetricStart] = useState(goal?.metric_start != null ? String(goal.metric_start) : '')
  const [metricTarget, setMetricTarget] = useState(goal?.metric_target != null ? String(goal.metric_target) : '')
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

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!title.trim()) return
    if (startDate && targetDate && targetDate < startDate) {
      setError(t('Target date must be on or after start date.'))
      return
    }
    const time = !daily && metricKind && duration ? new FormData(e.currentTarget) : null
    const payload = {
      title: title.trim(),
      success_percent: success === '' ? null : Number(success),
      start_date: startDate || null,
      target_date: targetDate || null,
      parent_id: parentId || null,
      counts_towards_parent: parentId ? countsTowardsParent : false,
      pinned_to_today: pinnedToToday,
      metric_kind: metricKind,
      metric_start: daily ? Number(baseline) : time ? durationValue(time, 'start') : metricKind && metricStart !== '' ? Number(metricStart) : null,
      metric_target: daily ? 10 : time ? durationValue(time, 'target') : metricKind && metricTarget !== '' ? Number(metricTarget) : null,
      metric_unit: daily ? '' : time ? DURATION_UNIT : metricKind ? metricUnit : '',
    }
    act((async () => {
      if (goal) await updateGoal(goal.id, payload)
      else await createGoal(payload)
      onClose()
    })())
  }

  const parents = goals.filter((g) => !g.deleted_at && g.id !== goal?.id)

  return (
    <Dialog title={goal ? t('Edit goal') : t('New goal')} onClose={onClose} testId="goal-form">
      <form ref={form} className="space-y-4" onSubmit={submit} data-goal-form>
        <Field label={t('Title')}><Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} data-goal-title /></Field>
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
        {parentId && parents.find((p) => p.id === parentId)?.metric_kind !== 'daily_rating' && (
          <Switch checked={countsTowardsParent} onChange={setCountsTowardsParent} label={t('Counts towards parent')} />
        )}
        <Switch checked={pinnedToToday} onChange={setPinnedToToday} label={t('Pin tracker to Today')} />
        {!metricKind && (
          <Field label={t('Success target (%)')}>
            <Input type="number" inputMode="numeric" min={1} max={100} step={1} placeholder="100"
              value={success} onChange={(e) => setSuccess(e.target.value)} data-goal-success />
          </Field>
        )}
        <Field label={t('Manual metric')}>
          <Select value={metricKind} onChange={(e) => setMetricKind(e.target.value)} data-goal-metric-kind>
            <option value="">{t('None (derived from linked items)')}</option>
            <option value="total">{t('Total (adds up)')}</option>
            <option value="milestone">{t('Reach a target')}</option>
            <option value="latest">{t('Latest value')}</option>
            {(!entries.length || goal?.metric_unit !== DURATION_UNIT) && <option value="daily_rating">{t('Daily rating (0–10)')}</option>}
            <option value="average">{t('Average of entries')}</option>
            <option value="running_average">{t('Running average')}</option>
          </Select>
        </Field>
        {daily ? (
          <Field label={t('Daily baseline')}><Input type="number" min={0} max={10} step="any" required value={baseline} onChange={(e) => setBaseline(e.target.value)} /></Field>
        ) : metricKind && (
          <>
            {canChangeFormat && <Switch checked={duration} disabled={!duration && !compatible} onChange={changeFormat} label={t('Hours and minutes')} />}
            {duration ? (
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
              <div className="grid grid-cols-3 gap-2">
                <Field label={t('Start')}><Input type="number" step="any" value={metricStart} onChange={(e) => setMetricStart(e.target.value)} /></Field>
                <Field label={t('Target')}><Input type="number" step="any" value={metricTarget} onChange={(e) => setMetricTarget(e.target.value)} /></Field>
                <Field label={t('Unit')}><Input pattern="(?!h:mm$).*" value={metricUnit} maxLength={40} onChange={(e) => setMetricUnit(e.target.value)} placeholder="kg" /></Field>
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
