import { useTaskDraft } from './taskDraft'
// What completing a task moves (fork: task-effects): the activity it logs, while Habits is
// on, and the stats it moves by points, while Goals is on: the same effects an activity's
// and a stat's page edit, with the task (a repeating one's series) as their source.
import { useRef, useState, type FormEvent } from 'react'
import { removeEffect } from '../../lib/activityActions'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { useEffectRows, useStatRows } from '../../lib/localData'
import { addStatEffect, updateStatEffect } from '../../lib/statActions'
import type { Effect, Task } from '../../lib/types'
import { Button, Select, SignedInput } from '../../ui'
import { act } from '../actionError'
import { undoBatch } from '../../lib/undo'
import { readSigned } from '../habits/activities/readSigned'
import { effectSource, statEffectsOf } from './taskEffects'
import { TaskActivityPicker } from './TaskActivityPicker'
import { capText, liveEffortStat, useTaskEffects } from './useTaskEffects'

function PointsCell({ effect }: { effect: Effect }) {
  const draftTask = useTaskDraft()
  const [text, setText] = useState(String(effect.amount))
  // A saved or synced amount shows without remounting the field, so focus stays in it after Enter.
  const [shown, setShown] = useState(effect.amount)
  if (shown !== effect.amount) { setShown(effect.amount); setText(String(effect.amount)) }
  const save = () => {
    const n = readSigned(text)
    if (n === null || n === 0) return setText(String(effect.amount))
    if (n !== effect.amount) draftTask ? draftTask.points(effect.id, n) : act(updateStatEffect(effect.id, { amount: n }))
  }
  return <SignedInput aria-label={t('Points')} value={text} onValueChange={setText} onBlur={save}
    onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }} className="w-24" data-task-stat-points={effect.id} />
}

function StatEffects({ task }: { task: Task }) {
  const stats = useStatRows().filter(liveEffortStat)
  // An effect on a deleted stat is hidden until the stat is restored.
  const draftTask = useTaskDraft()
  const live = useEffectRows()
  const effects = statEffectsOf(task, draftTask?.effects ?? live).filter((e) => stats.some((s) => s.id === e.target_id))
  const [pick, setPick] = useState('')
  const [points, setPoints] = useState('')
  const n = readSigned(points)
  const ready = !!pick && n !== null && n !== 0
  const name = (e: Effect) => stats.find((s) => s.id === e.target_id)?.title ?? t('Deleted')
  function add(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    if (draftTask) draftTask.points('', n!, pick)
    else act(addStatEffect(pick, { kind: 'task', id: effectSource(task) }, { trigger: '', amount: n! }))
    setPick('')
    setPoints('')
  }
  // Undo inside the dialog: the page's toast sits under its modal (as StatEffectsEditor).
  const [removed, setRemoved] = useState<{ label: string; undoId: string } | null>(null)
  const remove = (e: Effect) => draftTask ? draftTask.points(e.id, 0) : act(removeEffect(e.id).then((r) => { if (r) setRemoved({ label: r.label, undoId: r.entry.id }) }))
  // Focus goes to the picker, which stays, before Undo leaves (as StatEffectsEditor.restore).
  const picker = useRef<HTMLSelectElement>(null)
  const restore = (undoId: string) => act(undoBatch(undoId).then(() => { picker.current?.focus(); setRemoved((c) => (c?.undoId === undoId ? null : c)) }))
  return (
    <div className="space-y-3" data-task-stats>
      {removed && (
        <div className="flex items-center gap-2 text-meta" key={removed.undoId}>
          <span role="status" className="min-w-0 flex-1 truncate">{removed.label}</span>
          <Button type="button" size="sm" variant="secondary" autoFocus onClick={() => restore(removed.undoId)} data-task-stat-undo>{t('Undo')}</Button>
        </div>
      )}
      {effects.length > 0 && (
        <ul className="space-y-1">
          {effects.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-meta" data-task-stat={e.id}>
              <PointsCell effect={e} />
              <span className="min-w-0 flex-1 truncate text-default">{name(e)}{e.cap !== null && e.cap !== undefined && <span className="text-muted" data-task-stat-cap>{capText(e)}</span>}</span>
              <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name: name(e) })} onClick={() => remove(e)} />
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={add} data-task-stat-add>
        <Select ref={picker} aria-label={t('Stat')} value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 basis-40" data-task-stat-pick>
          <option value="">{t('Choose a stat…')}</option>
          {stats.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </Select>
        <SignedInput aria-label={t('Points when done')} value={points} onValueChange={setPoints} placeholder="+1" className="w-24" data-task-stat-new-points />
        <Button type="submit" size="sm" variant="secondary" disabled={!ready}>{t('Add')}</Button>
      </form>
    </div>
  )
}

export function TaskEffects({ task, userId, close }: { task: Task; userId: string; close: () => void }) {
  const fx = useTaskEffects(task)
  return (
    <div className="space-y-5" data-task-effects>
      {fx.activityOn && (
        <section aria-label={t('Activity')} className="space-y-2">
          <h3 className="text-meta font-medium text-muted">{t('Activity')}</h3>
          <TaskActivityPicker taskId={effectSource(task)} userId={userId} close={close} />
        </section>
      )}
      {fx.goalsOn && (
        <section aria-label={t('Stats')} className="space-y-2">
          <h3 className="text-meta font-medium text-muted">{t('Stats')}</h3>
          <StatEffects task={task} />
        </section>
      )}
    </div>
  )
}
