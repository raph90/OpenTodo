import { useState } from 'react'
import { formatShort } from '../../lib/dates'
import { successPercent, type GoalEvaluation } from '../../lib/goals'
import { t } from '../../lib/i18n'
import type { Goal } from '../../lib/types'
import { Button, Dialog } from '../../ui'

const toTwoDecimals = (value: number) => Math.round(value * 100) / 100

export function GoalCalculation({ goal, evaluation, goals, metricName }: { metricName?: string; goal: Goal; evaluation: GoalEvaluation; goals: Goal[] }) {
  const [open, setOpen] = useState(false)
  const { items, progress, windowStart, windowEnd } = evaluation
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  const threshold = successPercent(goal)
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} data-goal-calculation>{t('Calculation')}</Button>
      {open && (
        <Dialog title={t('Calculation')} onClose={() => setOpen(false)} testId="goal-calculation">
          <div className="space-y-4 tabular-nums">
            <div className="text-meta text-muted">{goal.title} · {formatShort(windowStart)} – {formatShort(windowEnd)}</div>
            {items.length === 0 && <p>{goal.done_at ? t('Marked done') : t('No items contribute yet')}</p>}
            {items.map((item) => {
              const child = item.kind === 'subgoal' && goals.find((g) => g.id === item.id)
              const target = child && successPercent(child)
              const detail = item.average
                ? (item.average.group === 'week' ? t('{n, plural, one {Average of # week} other {Average of # weeks}} · {value}', { n: item.average.count, value: item.average.detail }) : t('{n, plural, one {Average of # day} other {Average of # days}} · {value}', { n: item.average.count, value: item.average.detail }))
                : item.kind === 'habit' && item.detail === '0/0' ? t('No closed periods · counts as zero')
                  : item.kind === 'habit' ? t('{value} kept', { value: item.detail })
                    : target ? t('{value} of {target}% target', { value: item.detail, target }) : item.detail
              return (
                <div key={item.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-strong">{item.kind === 'metric' ? metricName ?? t('Metric') : item.label}</div>
                    <div className="text-meta text-muted">{detail}</div>
                    <div className="text-meta">{t('{score}% × weight {weight} / {total}', { score: toTwoDecimals(item.score * 100), weight: item.weight, total: toTwoDecimals(total) })}</div>
                  </div>
                  <span className="shrink-0 font-medium">{t('{n} pts', { n: toTwoDecimals(100 * item.score * item.weight / total) })}</span>
                </div>
              )
            })}
            <div className="flex justify-between border-t border-default pt-3 font-semibold text-strong">
              <span>{t('Progress')}</span><span>{Math.round(progress * 100)}%</span>
            </div>
            {threshold !== null && <p className="text-meta text-muted">{t('Success target {n}%', { n: threshold })}</p>}
            {items.some((item) => item.kind === 'habit') && <p className="text-meta text-muted">{t('Habits count completed days or periods. Today is still open.')}</p>}
          </div>
        </Dialog>
      )}
    </>
  )
}
