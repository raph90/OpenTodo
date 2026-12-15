// Habits done or skipped today move to a folded group at the end of the Habits screen
// (fork: habits-done-today), as completed tasks do; the fold is kept for the session.
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { threadDays, type HabitOptions } from '../../lib/habits'
import type { Task } from '../../lib/types'
import type { HabitGroup } from './useHabitsModel'
import { resettable } from '../../lib/moduleState'
import { ListGroupHeader } from '../../ui'

/** Whether `series` was kept (also its tiny version), skipped or failed today: settled for the day. */
export function doneToday(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions): boolean {
  const last = threadDays(series, rows, today, opts).at(-1)
  return last?.date === today && (last.state === 'done' || last.state === 'tiny' || last.state === 'skipped' || last.state === 'failed')
}

let openNow = false
resettable('habits.doneTodayOpen', () => { openNow = false })

/**
 * The ids seen not done while this view is open: one checked in or skipped here stays in place
 * (its note line, number and take-back with it) until the view opens again.
 */
export function useSeenOpen(open: readonly string[], visit: unknown = null): ReadonlySet<string> {
  const [state, setState] = useState<{ visit: unknown; seen: ReadonlySet<string> }>(() => ({ visit, seen: new Set(open) }))
  // A new visit (back from a habit's page, say) starts from what is open now.
  let current = state
  if (state.visit !== visit) {
    current = { visit, seen: new Set(open) }
    setState(current)
  }
  const key = open.join()
  useEffect(() => {
    setState((was) => (open.every((id) => was.seen.has(id)) ? was : { ...was, seen: new Set([...was.seen, ...open]) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the list
  }, [key])
  return current.seen
}

export function DoneToday({ habits, className = '', listClassName = 'space-y-0.5', children }: { habits: readonly Task[]; className?: string; listClassName?: string; children: (x: Task) => ReactNode }) {
  const [open, setOpen] = useState(openNow)
  if (habits.length === 0) return null
  return (
    <section aria-label={t('Done today')} data-habit-group="done" className={className}>
      <ListGroupHeader title={t('Done today')} count={habits.length} collapsed={!open}
        onToggle={() => setOpen((v) => (openNow = !v))} />
      {open && <ul className={listClassName}>{habits.map(children)}</ul>}
    </section>
  )
}

type Groups = readonly { g: HabitGroup; items: readonly Task[] }[]

/**
 * The screen's groups without the habits done or skipped today, and those habits; one done while the
 * list is open stays in place until the next visit. `visit` changes when the list is left and shown again.
 */
export function useDoneSplit(groups: Groups, open: readonly Task[], rowsOf: (t: Task) => readonly Task[], today: string, opts: HabitOptions | undefined, visit: unknown): { groups: Groups; done: readonly Task[] } {
  const doneIds = useMemo(() => new Set(open.filter((x) => doneToday(x, rowsOf(x), today, opts)).map((x) => x.id)), [open, rowsOf, today, opts])
  const seen = useSeenOpen(useMemo(() => open.filter((x) => !doneIds.has(x.id)).map((x) => x.id), [open, doneIds]), visit)
  return useMemo(() => {
    const isDone = (x: Task) => doneIds.has(x.id) && !seen.has(x.id)
    return {
      groups: groups.map(({ g, items }) => ({ g, items: items.filter((x) => !isDone(x)) })).filter((x) => x.items.length > 0),
      done: open.filter(isDone),
    }
  }, [groups, open, doneIds, seen])
}
