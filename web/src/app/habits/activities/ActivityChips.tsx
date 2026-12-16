// The chip row on the Habits screen (OpenSpec change activities, D6): one
// sideways-scrolling line of activities in the content, absent without any. A
// tap logs the usual serving; a long press, right-click or the context-menu key
// asks for an amount.
import { useState } from 'react'
import { servingOf, amountText, isOpenActivity } from '../../../lib/activities'
import { t } from '../../../lib/i18n'
import { useLiveTasks } from '../../../lib/liveTasks'
import type { Task } from '../../../lib/types'
import { LogDialog } from './LogDialog'
import { logServing } from './ActivitiesTab'
import { useLogPress } from './useLogPress'

function Chip({ activity, today, ask }: { activity: Task; today: string; ask: (a: Task) => void }) {
  const press = useLogPress(() => logServing(activity, today), () => ask(activity))
  const serving = servingOf(activity)
  return (
    <li className="shrink-0">
      <button type="button" {...press} data-activity-chip={activity.id}
        aria-label={t('Log {amount} {title}', { amount: amountText(serving, activity.habit_unit ?? ''), title: activity.title })}
        className="flex min-h-8 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-meta text-default hover:bg-hover">
        <span className="text-muted" aria-hidden="true">+</span>{activity.title}
      </button>
    </li>
  )
}

export function ActivityChips({ tasks: given, today }: { tasks?: readonly Task[]; today: string }) {
  const [asking, setAsking] = useState<Task | null>(null)
  const live = useLiveTasks()
  const tasks = given ?? live ?? []
  const activities = tasks.filter(isOpenActivity).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
  if (activities.length === 0) return null
  return (
    <section aria-label={t('Activities')} className="mb-4" data-activity-chips>
      <ul className="-mx-page-gutter flex scroll-px-page-gutter gap-2 overflow-x-auto px-page-gutter pb-1">
        {activities.map((a) => <Chip key={a.id} activity={a} today={today} ask={setAsking} />)}
      </ul>
      {asking && <LogDialog activity={asking} mode={{ kind: 'add' }} today={today} onClose={() => setAsking(null)} />}
    </section>
  )
}
