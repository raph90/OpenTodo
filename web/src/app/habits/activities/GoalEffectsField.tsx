// The activities an Average goal "from activities" reads, chosen in the goal
// form (OpenSpec change activities, D6): a draft of (activity, amount) rows,
// saved with the goal by saveGoalEffects.
import { useState } from 'react'
import { addEffect, removeEffect, updateEffect } from '../../../lib/activityActions'
import { isListedActivity, isOpenActivity } from '../../../lib/activities'
import { t } from '../../../lib/i18n'
import type { Effect, Task } from '../../../lib/types'
import { Button, SignedInput, Select } from '../../../ui'
import { readSigned } from './readSigned'

export interface DraftEffect { id?: string; activityId: string; amount: string }

export function draftOf(goalId: string | undefined, effects: readonly Effect[]): DraftEffect[] {
  if (!goalId) return []
  return effects.filter((e) => !e.deleted_at && e.target_kind === 'goal' && e.target_id === goalId).map((e) => ({ id: e.id, activityId: e.source_id, amount: String(e.amount) }))
}

/** Writes the draft: new rows added, changed amounts updated, removed rows deleted. */
export async function saveGoalEffects(goalId: string, draft: readonly DraftEffect[], before: readonly DraftEffect[]): Promise<void> {
  const kept = new Set(draft.map((d) => d.id).filter(Boolean))
  for (const b of before) if (b.id && !kept.has(b.id)) await removeEffect(b.id)
  for (const d of draft) {
    const n = readSigned(d.amount)
    if (n === null || n === 0 || !d.activityId) continue
    const was = before.find((b) => b.id && b.id === d.id)
    if (!d.id) await addEffect(d.activityId, { kind: 'goal', id: goalId }, n)
    else if (was && readSigned(was.amount) !== n) await updateEffect(d.id, { amount: n })
  }
}

export function GoalEffectsField({ tasks, value, onChange }: { tasks: readonly Task[]; value: readonly DraftEffect[]; onChange: (next: DraftEffect[]) => void }) {
  const activities = tasks.filter(isListedActivity)
  const [pick, setPick] = useState('')
  const [amount, setAmount] = useState('')
  const n = readSigned(amount)
  const set = (i: number, patch: Partial<DraftEffect>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  return (
    <div data-goal-effects>
      {value.length > 0 && (
        <ul className="mb-2 space-y-1">
          {value.map((d, i) => {
            // Names come from every live activity, a one-off included; only the picker leaves one-offs out.
            const name = tasks.find((a) => a.id === d.activityId && isOpenActivity(a))?.title ?? t('Deleted')
            return (
              <li key={d.id ?? `new-${i}`} className="flex items-center gap-2 text-meta" data-goal-effect={d.activityId}>
                <span className="min-w-0 flex-1 truncate text-default">{name}</span>
                <SignedInput aria-label={t('Amount per unit of {name}', { name })} value={d.amount} onValueChange={(amount) => set(i, { amount })} className="w-24" />
                <Button type="button" size="sm" variant="ghost" icon="x" aria-label={t('Remove {name}', { name })} onClick={() => onChange(value.filter((_, j) => j !== i))} />
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label={t('Activity')} value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 basis-40" data-goal-effect-activity>
          <option value="">{activities.length ? t('Choose an activity…') : t('No activities yet')}</option>
          {activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
        </Select>
        <SignedInput aria-label={t('Amount per unit')} value={amount} onValueChange={setAmount} placeholder="+1" className="w-24" data-goal-effect-amount />
        <Button type="button" size="sm" variant="secondary" disabled={!pick || n === null || n === 0} data-goal-effect-add
          onClick={() => { onChange([...value, { activityId: pick, amount }]); setPick(''); setAmount('') }}>{t('Add')}</Button>
      </div>
    </div>
  )
}
