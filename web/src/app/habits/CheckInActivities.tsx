// Activities inside a check-in (fork change checkin-activities): under a kept day's note,
// the activity logs tied to the check-in, each opening the log dialog to edit it, and
// Add activity, which logs one on the check-in's day tied to it, with one Undo.
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { amountText, isListedActivity, servingOf } from '../../lib/activities'
import { logActivity } from '../../lib/activityActions'
import { logsOfCheckIn } from '../../lib/checkInActivities'
import { currentLocale, t } from '../../lib/i18n'
import { useHabitTallies } from '../../lib/localData'
import type { HabitTally, Task } from '../../lib/types'
import { Button, Field, Icon, Input, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { LogDialog } from './activities/LogDialog'

export function CheckInActivities({ record, date, tasks, today }: { record: Task; date: string; tasks: readonly Task[]; today: string }) {
  const tallies = useHabitTallies()
  const logs = useMemo(() => logsOfCheckIn(tallies, record.id), [tallies, record.id])
  const activities = useMemo(() => tasks.filter(isListedActivity).sort((a, b) => a.title.localeCompare(b.title)), [tasks])
  const byId = (id: string) => tasks.find((x) => x.id === id)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<HabitTally | null>(null)
  const editingActivity = editing && byId(editing.series_id)
  return (
    <section className="mt-4" aria-label={t('Activities')} data-checkin-activities>
      <h3 className="px-2 pb-1 text-meta font-medium text-muted">{t('Activities')}</h3>
      {logs.length > 0 && (
        <ul className="mb-2">
          {logs.map((row) => {
            const activity = byId(row.series_id)
            return (
              <li key={row.id}>
                <button type="button" onClick={() => setEditing(row)} data-checkin-activity={row.id}
                  className="flex min-h-10 w-full items-center gap-3 rounded-control px-2 py-1 text-start text-meta hover:bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="text-default">{activity?.title ?? t('Deleted')}</span>
                    <span className="tabular-nums text-muted"> · {amountText(row.count, activity?.habit_unit ?? '', currentLocale())}</span>
                    {row.note && <span className="block whitespace-pre-wrap wrap-anywhere text-muted">{row.note}</span>}
                  </span>
                  <Icon name="pencil" size="sm" className="shrink-0 text-muted" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {adding
        ? <AddActivity activities={activities} date={date} recordId={record.id} today={today} onDone={() => setAdding(false)} />
        // A future day's check-in takes no logs yet: a log is never dated after today.
        : activities.length > 0 && date <= today && <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdding(true)} data-checkin-add-activity>{t('Add activity')}</Button>}
      {editing && editingActivity && <LogDialog activity={editingActivity} mode={{ kind: 'entry', entry: editing }} today={today} onClose={() => setEditing(null)} />}
    </section>
  )
}

function AddActivity({ activities, date, recordId, today, onDone }: { activities: readonly Task[]; date: string; recordId: string; today: string; onDone: () => void }) {
  const [id, setId] = useState(activities[0]?.id ?? '')
  const activity = activities.find((a) => a.id === id)
  const [amount, setAmount] = useState(() => (activity ? String(servingOf(activity)) : ''))
  const [note, setNote] = useState('')
  const value = Number(amount.trim().replace(',', '.'))
  const valid = !!activity && Number.isFinite(value) && value > 0
  // One log per submission: a second click or Enter while it is saved adds nothing (PR 218 review).
  // A ref, not only state: two submits before the next render must still see the first.
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const release = () => { pending.current = false; setBusy(false) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid || pending.current) return
    pending.current = true
    setBusy(true)
    act(logActivity(id, { add: value }, { date, today, note: note.trim() || undefined, checkin: recordId }).then((r) => {
      // Closes only once logged, so what was typed is never lost.
      if (!r?.entry) return release()
      showUndoToast(r.label, r.entry.id)
      onDone()
    }, (err: unknown) => {
      release()
      throw err
    }))
  }
  return (
    <form className="space-y-3 rounded-control border border-soft p-3" onSubmit={submit} data-checkin-add-form>
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <Field label={t('Activity')}>
          <Select value={id} onChange={(e) => { setId(e.target.value); const a = activities.find((x) => x.id === e.target.value); if (a) setAmount(String(servingOf(a))) }} data-checkin-activity-pick>
            {activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </Select>
        </Field>
        <Field label={activity?.habit_unit?.trim() ? t('Amount ({unit})', { unit: activity.habit_unit.trim() }) : t('Amount')}>
          <Input value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="tabular-nums" data-checkin-activity-amount />
        </Field>
      </div>
      <Field label={t('Note')}>
        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} data-checkin-activity-note />
      </Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" disabled={!valid || busy} data-checkin-activity-save>{t('Add')}</Button>
      </div>
    </form>
  )
}
