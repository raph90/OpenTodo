// Habits done today move to a folded group at the end of the Habits screen (fork:
// habits-done-today), as completed tasks do, and those skipped or failed today to a second
// one after it (today-habit-deck D7); each fold is kept for the session.
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { threadDays, type HabitOptions } from '../../lib/habits'
import type { Task } from '../../lib/types'
import type { HabitGroup } from './useHabitsModel'
import { resettable } from '../../lib/moduleState'
import { ListGroupHeader } from '../../ui'
import { touchMark, touchedSince } from '../../lib/habitTouched'

/** Whether `series` was kept (also its tiny version), skipped or failed today: settled for the day. */
export function doneToday(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions): boolean {
  const last = threadDays(series, rows, today, opts).at(-1)
  return last?.date === today && (last.state === 'done' || last.state === 'tiny' || last.state === 'skipped' || last.state === 'failed')
}

/** Whether today ended kept (also its tiny version) rather than skipped or failed. */
function keptToday(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions): boolean {
  const last = threadDays(series, rows, today, opts).at(-1)
  return last?.state === 'done' || last?.state === 'tiny'
}

const openNow = { done: false, settled: false }
resettable('habits.doneTodayOpen', () => { openNow.done = false; openNow.settled = false })

/**
 * The ids seen not done while this view is open and since checked in, skipped or set here: such
 * a one stays in place (its note line, number and take-back with it) until the view opens again.
 * One settled on another device and synced in moves to its group at once.
 */
export function useSeenOpen(open: readonly string[], visit: unknown = null): ReadonlySet<string> {
  const [state, setState] = useState<{ visit: unknown; seen: ReadonlySet<string>; mark: number }>(() => ({ visit, seen: new Set(open), mark: touchMark() }))
  // A new visit (back from a habit's page, say) starts from what is open now.
  let current = state
  if (state.visit !== visit) {
    current = { visit, seen: new Set(open), mark: touchMark() }
    setState(current)
  }
  const key = open.join()
  useEffect(() => {
    setState((was) => (open.every((id) => was.seen.has(id)) ? was : { ...was, seen: new Set([...was.seen, ...open]) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the list
  }, [key])
  // Read on every render: the write that settles a habit here renders the list again.
  const kept = [...current.seen].filter((id) => touchedSince(id, current.mark))
  const keptKey = kept.join()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `keptKey` names the set
  return useMemo(() => new Set(kept), [keptKey])
}

/** A folded group of the habits settled today: Done today, or Skipped / Failed with `kind` settled. */
export function DoneToday({ habits, kind = 'done', className = '', listClassName = 'space-y-0.5', children }: { habits: readonly Task[]; kind?: 'done' | 'settled'; className?: string; listClassName?: string; children: (x: Task) => ReactNode }) {
  const [open, setOpen] = useState(openNow[kind])
  if (habits.length === 0) return null
  const title = kind === 'done' ? t('Done today') : t('Skipped / Failed')
  return (
    <section aria-label={title} data-habit-group={kind} className={className}>
      <ListGroupHeader title={title} count={habits.length} collapsed={!open}
        onToggle={() => setOpen((v) => (openNow[kind] = !v))} />
      {open && <ul className={listClassName}>{habits.map(children)}</ul>}
    </section>
  )
}

type Groups = readonly { g: HabitGroup; items: readonly Task[] }[]

/**
 * The screen's groups without the habits done or skipped today, and those habits; one done while the
 * list is open stays in place until the next visit. `visit` changes when the list is left and shown again.
 */
export function useDoneSplit(groups: Groups, open: readonly Task[], rowsOf: (t: Task) => readonly Task[], today: string, opts: HabitOptions | undefined, visit: unknown): { groups: Groups; done: readonly Task[]; settled: readonly Task[] } {
  const doneIds = useMemo(() => new Set(open.filter((x) => doneToday(x, rowsOf(x), today, opts)).map((x) => x.id)), [open, rowsOf, today, opts])
  // A new day starts a new visit: a habit settled here yesterday does not hold today's synced one in place.
  const seen = useSeenOpen(useMemo(() => open.filter((x) => !doneIds.has(x.id)).map((x) => x.id), [open, doneIds]), `${String(visit)}@${today}`)
  return useMemo(() => {
    const isDone = (x: Task) => doneIds.has(x.id) && !seen.has(x.id)
    return {
      groups: groups.map(({ g, items }) => ({ g, items: items.filter((x) => !isDone(x)) })).filter((x) => x.items.length > 0),
      done: open.filter((x) => isDone(x) && keptToday(x, rowsOf(x), today, opts)),
      settled: open.filter((x) => isDone(x) && !keptToday(x, rowsOf(x), today, opts)),
    }
  }, [groups, open, doneIds, seen, rowsOf, today, opts])
}
