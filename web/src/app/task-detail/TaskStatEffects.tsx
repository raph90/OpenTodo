// The stats completing a task moves, and by how many points (fork: task-effects): the
// same effect a stat's page edits with the task as its source, edited from the task.
import { useState, type FormEvent } from 'react'
import { removeEffect } from '../../lib/activityActions'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { useEffectRows, useStatRows } from '../../lib/localData'
import { addStatEffect, updateStatEffect } from '../../lib/statActions'
import type { Effect, Task } from '../../lib/types'
import { Button, Select, SignedInput } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { readSigned } from '../habits/activities/readSigned'
import { effectSource, statEffectsOf } from './taskEffects'

function PointsCell({ effect }: { effect: Effect }) {
  const [text, setText] = useState(String(effect.amount))
  const save = () => {
    const n = readSigned(text)
    if (n === null || n === 0) return setText(String(effect.amount))
    if (n !== effect.amount) act(updateStatEffect(effect.id, { amount: n }))
  }
  return <SignedInput aria-label={t('Points')} value={text} onValueChange={setText} onBlur={save}
    onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} className="w-24" data-task-stat-points={effect.id} />
}

export function TaskStatEffects({ task }: { task: Task }) {
  const stats = useStatRows().filter((s) => !s.deleted_at)
  const effects = statEffectsOf(task, useEffectRows())
  const [pick, setPick] = useState('')
  const [points, setPoints] = useState('')
  const n = readSigned(points)
  const ready = !!pick && n !== null && n !== 0
  const name = (e: Effect) => stats.find((s) => s.id === e.target_id)?.title ?? t('Deleted')
  function add(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    act(addStatEffect(pick, { kind: 'task', id: effectSource(task) }, { trigger: '', amount: n! }))
    setPick('')
    setPoints('')
  }
  const remove = (e: Effect) => act(removeEffect(e.id).then((r) => { if (r) showUndoToast(r.label, r.entry.id) }))
  return (
    <div className="space-y-3" data-task-stats>
      {effects.length > 0 && (
        <ul className="space-y-1">
          {effects.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-meta" data-task-stat={e.id}>
              <PointsCell key={e.amount} effect={e} />
              <span className="min-w-0 flex-1 truncate text-default">{name(e)}</span>
              <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name: name(e) })} onClick={() => remove(e)} />
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={add} data-task-stat-add>
        <Select aria-label={t('Stat')} value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 basis-40" data-task-stat-pick>
          <option value="">{t('Choose a stat…')}</option>
          {stats.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </Select>
        <SignedInput aria-label={t('Points when done')} value={points} onValueChange={setPoints} placeholder="+1" className="w-24" data-task-stat-new-points />
        <Button type="submit" size="sm" variant="secondary" disabled={!ready}>{t('Add')}</Button>
      </form>
    </div>
  )
}
