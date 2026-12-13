// A habit-sourced Average goal's days (OpenSpec change goal-average-metric, D5): the
// habit's numbers newest first, read-only, with a link to the habit, in place of the
// goal's own metric history. Read from the device's rows, so it renders offline.
import { useState } from 'react'
import { formatDate } from '../../lib/dates'
import type { AverageResult } from '../../lib/goalAverage'
import { metricDisplay } from '../../lib/goals'
import { t } from '../../lib/i18n'
import type { Goal, Task } from '../../lib/types'
import { Button, EmptyState, ListGroupHeader } from '../../ui'
import { navigate } from '../router'
import { act } from '../actionError'
import { followEntity } from '../workspaceNav'

const PAGE = 20

export function HabitValues({ goal, habit, result, today }: { goal: Goal; habit: Task | undefined; result: AverageResult | undefined; today: string }) {
  const [shown, setShown] = useState(PAGE)
  if (!habit) return <EmptyState compact title={t('The habit this goal reads was deleted')} testId="habit-values-missing" />
  const days = [...(result?.buckets ?? [])].reverse()
  return (
    <section aria-label={t('Values')} data-habit-values>
      <ListGroupHeader title={t('Values')} count={days.length} />
      <Button size="sm" variant="ghost" className="mb-1" onClick={() => act(followEntity('task', habit.id).then(() => navigate({ view: 'habits', id: habit.id })))} data-habit-values-link>{habit.title || t('Untitled')}</Button>
      <ul className="divide-y divide-soft">
        {days.slice(0, shown).map((b) => (
          <li key={b.start} className="flex items-center justify-between gap-3 py-2 text-body" data-habit-value={b.start}>
            <span className="text-default">{b.start === b.end ? formatDate(b.start, 'full', undefined, today) : t('Week of {date}', { date: formatDate(b.start, 'full', undefined, today) })}</span>
            <span className={`tabular-nums ${b.filled || b.value === null ? 'text-muted' : 'text-strong'}`}>{b.value === null ? '–' : metricDisplay(goal, b.value)}</span>
          </li>
        ))}
      </ul>
      {shown < days.length && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setShown(shown + PAGE)}>{t('Show more')}</Button>}
    </section>
  )
}
