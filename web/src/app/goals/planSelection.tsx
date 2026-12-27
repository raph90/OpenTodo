// Ticked days on a goal's plan (fork change goal-plan-days): days, weeks and months take a
// tick, and what is planned then goes on every ticked day as one undoable batch. The ticks
// are this tab's, per goal; nothing is stored or synced.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { t } from '../../lib/i18n'
import { resettable } from '../../lib/moduleState'
import { planOnDays, type PlanSource } from '../../lib/goalPlanActions'
import { Button, ComboboxPanel, Popover } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import type { SourceRow } from './GoalPlan'

const EMPTY: ReadonlySet<string> = new Set()
const picked = new Map<string, ReadonlySet<string>>()
const listeners = new Set<() => void>()
/** The last day ticked by itself, per goal: Shift ticks the days from it. */
const anchors = new Map<string, string>()
resettable('goalPlanSelection', () => { picked.clear(); anchors.clear() })

export function pickedDays(goalId: string): ReadonlySet<string> {
  return picked.get(goalId) ?? EMPTY
}

export function setPickedDays(goalId: string, days: Iterable<string>): void {
  const next = new Set(days)
  if (next.size) picked.set(goalId, next)
  else { picked.delete(goalId); anchors.delete(goalId) }
  listeners.forEach((fn) => fn())
}

/**
 * Keep a goal's ticks to `days`, the days its plan shows: a tick on a day the plan no longer
 * shows is dropped, and every tick goes when the plan leaves the screen (the ticks are the
 * open page's).
 */
export function useTicksWithin(goalId: string, days: readonly string[]): void {
  const key = days.join(',')
  useEffect(() => {
    const shown = new Set(key ? key.split(',') : [])
    const now = pickedDays(goalId)
    if ([...now].some((d) => !shown.has(d))) setPickedDays(goalId, [...now].filter((d) => shown.has(d)))
  }, [goalId, key])
  useEffect(() => () => setPickedDays(goalId, []), [goalId])
}

export function usePickedDays(goalId: string): ReadonlySet<string> {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => pickedDays(goalId), () => EMPTY)
}

/** Tick or untick a day; with `range`, tick every day of `order` from the last day ticked to this one. */
export function tickDay(goalId: string, date: string, range: boolean, order: readonly string[]): void {
  const now = new Set(pickedDays(goalId))
  const from = anchors.get(goalId)
  if (range && from) {
    const [a, b] = [order.indexOf(from), order.indexOf(date)].sort((x, y) => x - y)
    if (a >= 0) for (const d of order.slice(a, b + 1)) now.add(d)
  } else if (now.has(date)) now.delete(date)
  else now.add(date)
  anchors.set(goalId, date)
  setPickedDays(goalId, now)
}

/** Tick a week's or a month's days from today on, or untick them when all of them are ticked. */
export function tickDays(goalId: string, days: readonly string[]): void {
  const now = new Set(pickedDays(goalId))
  const all = days.every((d) => now.has(d))
  for (const d of days) (all ? now.delete(d) : now.add(d))
  setPickedDays(goalId, now)
}

/**
 * Plan a source on `date`, or on every ticked day when `date` is one of several ticked
 * (a drop or a day's + on a ticked day plans them all), with Undo. The ticks clear once used.
 */
export function planOnPicked(goalId: string, source: PlanSource, date: string | null): void {
  const ticked = pickedDays(goalId)
  const days = date === null || (ticked.has(date) && ticked.size > 1) ? [...ticked] : [date]
  if (days.length > 1 || date === null) setPickedDays(goalId, [])
  act(planOnDays(goalId, source, days).then((r) => { if (r) showUndoToast(r.label, r.entry?.id ?? null) }))
}

/** A tick box for a day, or for a week's or a month's days; `mixed` when some of them are ticked. */
export function DayTick({ label, checked, mixed = false, reveal, onTick, ...hooks }: { label: string; checked: boolean; mixed?: boolean; reveal: boolean; onTick: (range: boolean) => void } & Record<`data-${string}`, string | undefined>) {
  return (
    <input type="checkbox" {...hooks} aria-label={label} checked={checked} aria-checked={mixed ? 'mixed' : checked}
      ref={(el) => { if (el) el.indeterminate = mixed }}
      className={`row-tick size-4 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${reveal ? 'ui-reveal' : ''}`}
      onClick={(e) => { e.preventDefault(); onTick(e.shiftKey) }} onChange={() => {}} />
  )
}

/** While days are ticked: how many, Plan… to choose what goes on them, and Clear. */
export function PickedBar({ goalId, sources }: { goalId: string; sources: SourceRow[] }) {
  const days = usePickedDays(goalId)
  const [choosing, setChoosing] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  if (!days.size) return null
  const count = t('{n, plural, one {# day} other {# days}}', { n: days.size })
  return (
    <div role="region" aria-label={t('Ticked days')} data-plan-picked
      className="sticky bottom-3 z-sticky mt-2 flex items-center gap-2 rounded-card border border-default bg-raised px-3 py-2 shadow-raised">
      <span className="min-w-0 flex-1 text-meta font-medium text-strong tabular-nums" data-plan-picked-count>{count}</span>
      <Button ref={anchor} size="sm" variant="primary" onClick={() => setChoosing(true)} data-plan-picked-plan>{t('Plan…')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setPickedDays(goalId, [])} data-plan-picked-clear>{t('Clear')}</Button>
      <Popover open={choosing} onClose={() => setChoosing(false)} anchor={anchor} label={t('Plan on {count}', { count })} width="sm:w-72">
        <ComboboxPanel label={t('Plan on {count}', { count })} placeholder={t('Find a habit, activity or task…')} source={sources}
          getKey={(s) => s.key} getLabel={(s) => s.title} getGroup={(s) => s.group}
          onPick={(s) => { setChoosing(false); planOnPicked(goalId, s.source, null) }} />
      </Popover>
    </div>
  )
}
