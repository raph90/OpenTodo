import { amountText, isActivityReading } from '../../lib/activities'
import { useState, type FormEvent } from 'react'
import { formatMinutes } from '../../lib/duration'
import { DURATION_UNIT } from '../../lib/goals'
import { deleteGoalMetric, editGoalMetric, logGoalMetric } from '../../lib/goalActions'
import { t } from '../../lib/i18n'
import { deleteReading } from '../../lib/measureActions'
import type { Goal, GoalMetricEntry } from '../../lib/types'
import { Button, ConfirmDialog, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DurationFields, durationValue } from './DurationFields'

interface Props {
  goal: Goal
  today: string
  entries: GoalMetricEntry[]
  /** False for a goal on an automatic measure: its readings can be deleted, not recorded or changed (measures D4). */
  recordable?: boolean
}

function EntryForm({ goal, today, entry, close }: Omit<Props, 'entries'> & { entry?: GoalMetricEntry; close?: () => void }) {
  const [original] = useState(entry)
  const [date, setDate] = useState(original?.date)
  const [value, setValue] = useState(original ? String(original.value) : '')
  const [note, setNote] = useState(original?.note ?? '')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const day = date ?? today

  const duration = goal.metric_unit === DURATION_UNIT
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const reading = duration ? durationValue(new FormData(form), 'reading') : value === '' ? null : Number(value)
    if (saving || !day || day > today || reading === null || !Number.isFinite(reading)) return
    setSaving(true)
    act((async () => {
      if (original) {
        await editGoalMetric(original, day, reading, note)
        close?.()
      } else {
        await logGoalMetric(goal, day, reading, note.trim())
        if (duration) form.reset()
        setDate(undefined)
        setValue('')
        setNote('')
      }
    })().finally(() => setSaving(false)))
  }

  return (
    <>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Input autoFocus={!!original} type="date" aria-label={t('Date')} required max={today} value={day} onChange={(e) => setDate(e.target.value)} disabled={saving} className="w-40" />
        {duration ? (
          <DurationFields name="reading" label={t('Value')} value={original?.value} disabled={saving} />
        ) : (
          <Input type="number" step="any" aria-label={t('Value')} required value={value} onChange={(e) => setValue(e.target.value)} disabled={saving} placeholder={goal.metric_unit || t('Value')} className="w-28" />
        )}
        <Input aria-label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} disabled={saving} placeholder={t('Note (optional)')} className="min-w-0 flex-auto basis-40" />
        <Button type="submit" size="sm" variant="primary" disabled={saving}>{original ? t('Save') : t('Log entry')}</Button>
        {original && (
          <>
            <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={close}>{t('Cancel')}</Button>
            <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => setDeleting(true)}>{t('Delete')}</Button>
          </>
        )}
      </form>
      {original && deleting && (
        <ConfirmDialog title={t('Delete this entry?')} confirmLabel={t('Delete')}
          consequence={t('This removes the reading and its note from the goal’s history.')}
          onConfirm={() => deleteGoalMetric(original.id)} onCancel={() => setDeleting(false)} />
      )}
    </>
  )
}

export function MetricHistory({ goal, entries, today, recordable = true }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const active = entries.some((entry) => entry.id === editing)
  return (
    <section className="mb-6" aria-label={t('Metric history')}>
      <h2 className="mb-2 text-meta font-medium text-muted">{t('Metric history')}</h2>
      {recordable && <EntryForm goal={goal} today={today} />}
      <ul className="mt-3 space-y-1">
        {entries.map((entry) => (
          <li key={entry.id}>
            {editing === entry.id ? (
              <EntryForm goal={goal} today={today} entry={entry} close={() => setEditing(null)} />
            ) : (
              <div className="flex items-center gap-3 text-meta">
                <span className="shrink-0 tabular-nums text-muted">{entry.date}</span>
                <span className="font-medium tabular-nums text-default">{goal.metric_unit === DURATION_UNIT ? formatMinutes(entry.value) : `${entry.value} ${goal.metric_unit}`}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{isActivityReading(entry) ? t('{title} ×{count}', { title: entry.activity.title, count: amountText(entry.activity.count, '') }) : entry.note}</span>
                {isActivityReading(entry) ? null : recordable
                  ? <Button type="button" size="sm" variant="ghost" disabled={active} onClick={() => setEditing(entry.id)}>{t('Edit')}</Button>
                  : <Button type="button" size="sm" variant="ghost" onClick={() => act(deleteReading(entry.id).then((undo) => showUndoToast(t('Deleted the reading'), undo)))}>{t('Delete')}</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
