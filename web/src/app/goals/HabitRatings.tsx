import { useState } from 'react'
import { removeGoalLink, setGoalLink } from '../../lib/goalActions'
import { ratingRoot, type DailyRating } from '../../lib/goalRatings'
import { continuedIds, isOpenHabit } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Goal, GoalLink, Task } from '../../lib/types'
import { Button, Input, Select } from '../../ui'
import { act } from '../actionError'

const points = (value: number) => Number(value.toFixed(2))
const signed = (value: number) => value > 0 ? `+${value}` : String(value)

interface Props {
  goal: Goal
  tasks: readonly Task[]
  links: readonly GoalLink[]
  days: DailyRating[]
}

export function HabitRatings({ goal, tasks, links, days }: Props) {
  const [id, setId] = useState('')
  const [amount, setAmount] = useState('')
  const rules = links.filter((l) => !l.deleted_at && l.goal_id === goal.id && l.target_kind === 'habit_points')
  const existing = rules.find((r) => r.target_id === id)
  const continued = continuedIds(tasks)
  const habits = tasks.filter((h) => isOpenHabit(h) && !continued.has(h.id))
  return (
    <section className="mb-6 space-y-3" aria-label={t('Habit points')}>
      <h2 className="text-body font-semibold text-strong">{t('Habit points')}</h2>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault()
        if (!id || !Number(amount)) return
        act(setGoalLink(goal.id, 'habit_points', id, Number(amount)).then(() => { setId(''); setAmount('') }))
      }}>
        <Select className="min-w-0 flex-auto basis-40" aria-label={t('Habit')} value={id} onChange={(e) => {
          const selected = e.target.value
          setId(selected)
          setAmount(String(rules.find((r) => r.target_id === selected)?.weight ?? ''))
        }}>
          <option value="">{t('Choose a habit')}</option>
          {habits.map((h) => <option key={h.id} value={ratingRoot(h, tasks)}>{h.title}</option>)}
        </Select>
        <Input type="number" step="any" required aria-label={t('Points to add or subtract')} placeholder={t('± points')} className="w-24" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Button size="sm" type="submit" variant="secondary" disabled={!id || !Number(amount)}>{existing ? t('Save') : t('Add')}</Button>
      </form>
      {rules.map((r) => (
        <div key={r.id} className="flex items-center gap-3 text-body">
          <span className="min-w-0 flex-1 truncate">{tasks.find((h) => h.id === r.target_id && !h.deleted_at)?.title || t('Unavailable habit')}</span>
          <span className="font-medium tabular-nums">{signed(r.weight)}</span>
          <Button size="sm" variant="ghost" onClick={() => act(removeGoalLink(r.id))}>{t('Remove')}</Button>
        </div>
      ))}
      <h2 className="text-meta font-medium text-muted">{t('Daily scores')}</h2>
      {!days.length && <p className="text-meta text-muted">{t('No scores in this period')}</p>}
      {days.map((day) => (
        <details key={day.date} className="surface-card px-3 py-2 text-body tabular-nums">
          <summary className="cursor-pointer"><span className="float-end font-medium">{points(day.value)} / 10</span>{day.date}</summary>
          <div className="mt-2 space-y-1 text-meta text-muted">
            <div className="flex justify-between gap-2">
              <span>{day.manual.length ? t('Manual rating') : t('Daily baseline')}</span><span>{points(day.base)}</span>
            </div>
            {day.adjustments.map((a, i) => <div key={i} className="flex justify-between gap-2"><span>{a.title}</span><span>{signed(a.points)}</span></div>)}
          </div>
        </details>
      ))}
    </section>
  )
}
