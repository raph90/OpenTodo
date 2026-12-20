import { useState } from 'react'
import { isListedActivity } from '../../../lib/activities'
import { t } from '../../../lib/i18n'
import { useLiveTasks } from '../../../lib/liveTasks'
import type { Task } from '../../../lib/types'
import { Icon } from '../../../ui'
import { LogDialog } from './LogDialog'
import { useActivityActions } from './ActivitiesTab'

function Chip({ activity, today, ask }: { activity: Task; today: string; ask: (a: Task) => void }) {
  const { open, log } = useActivityActions(activity, today, () => ask(activity))
  return (
    <li className="flex shrink-0 rounded-full border border-subtle bg-surface" data-activity-chip={activity.id}>
      <button type="button" {...open} data-activity-open
        className="min-h-8 rounded-s-full px-3 text-meta text-default hover:bg-hover pointer-coarse:min-h-11 pointer-coarse:min-w-11">
        {activity.title}
      </button>
      <button type="button" {...log} data-activity-log
        className="flex w-8 items-center justify-center rounded-e-full border-s border-subtle text-muted hover:bg-hover hover:text-default pointer-coarse:w-11">
        <Icon name="plus" size="sm" />
      </button>
    </li>
  )
}

export function ActivityChips({ tasks: given, today }: { tasks?: readonly Task[]; today: string }) {
  const [asking, setAsking] = useState<Task | null>(null)
  const live = useLiveTasks()
  const tasks = given ?? live ?? []
  const activities = tasks.filter(isListedActivity).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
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
