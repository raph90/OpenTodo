// The time grid scrolls sideways through days (fork change calendar-scroll-days): the
// period is drawn with as many days before and after it, the columns snap to whole days,
// and once a scroll settles the first day in view becomes the period's start. The grid is
// then drawn again around it and put back where it was, so nothing in view moves.
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react'
import { addDaysISO } from '../../lib/dates'
import { resettable } from '../../lib/moduleState'
import { daysFrom, weekDates } from '../../lib/calendar'

/** The days drawn for a period: as many again before and after it. */
export function drawnDays(period: readonly string[]): string[] {
  const n = period.length
  if (n === 0) return []
  const first = addDaysISO(period[0], -n)
  return Array.from({ length: 3 * n }, (_, i) => addDaysISO(first, i))
}

/**
 * The index of the drawn day at the scroller's start edge, from its scroll offset and the
 * width of one column. In a right-to-left page the offset is negative; its size is the same.
 */
export function settledIndex(scrollLeft: number, column: number, drawn: number): number {
  if (!(column > 0) || drawn <= 0) return 0
  return Math.min(drawn - 1, Math.max(0, Math.round(Math.abs(scrollLeft) / column)))
}

/** The scroll offset that puts drawn day `index` at the start edge, signed for the page's direction. */
export function offsetOf(index: number, column: number, rtl: boolean): number {
  return (rtl ? -1 : 1) * index * column
}

/** The width of one day column: the grid's width less the hour gutter, over the drawn days. */
export function columnWidth(scroller: HTMLElement, drawn: number): number {
  const column = scroller.querySelector<HTMLElement>('[data-calendar-grid] > [data-drop-day]')
  if (column && column.offsetWidth > 0) return column.offsetWidth
  const gutter = scroller.querySelector<HTMLElement>('[data-hour-gutter]')?.offsetWidth ?? 0
  return drawn > 0 ? Math.max(0, (scroller.scrollWidth - gutter) / drawn) : 0
}

/**
 * The element of `id` nearest the scroller's view: a span in Day is drawn once per day, the
 * days either side too, and scrolling to another copy would move the period (PR 194 review).
 */
export function nearestCopy(id: string, scroller: HTMLElement | null): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-cal-id="${CSS.escape(id)}"]`)]
  if (all.length < 2 || !scroller) return all[0] ?? null
  const view = scroller.getBoundingClientRect()
  const away = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return Math.max(0, view.left - r.left, r.right - view.right) }
  return all.reduce((best, el) => (away(el) < away(best) ? el : best))
}

/** How long a scroll must be still to count as settled, where the browser has no `scrollend`. */
const SETTLE_MS = 150

/**
 * Keep the period's first day at the start edge of `scroller` (on each new period and each
 * resize), and call `onSettle` with the drawn day a settled scroll stopped on, when it is
 * another one. `busy` (a drag or a placement) and a span drag hold the period: a scroll
 * that settles meanwhile is taken once they end.
 */
export function useScrollDays(scroller: RefObject<HTMLElement | null>, drawn: readonly string[], periodLength: number, enabled: boolean, busy: boolean, onSettle: (first: string) => void) {
  const start = periodLength
  const key = enabled ? `${drawn[0]}:${drawn.length}` : ''
  const latest = useRef({ drawn, start, busy, onSettle })
  latest.current = { drawn, start, busy, onSettle }
  const pending = useRef(false)
  const settleRef = useRef<() => void>(() => {})

  const place = () => {
    const el = scroller.current
    if (!el) return
    const rtl = getComputedStyle(el).direction === 'rtl'
    el.scrollLeft = offsetOf(latest.current.start, columnWidth(el, latest.current.drawn.length), rtl)
  }

  // A new period: put its first day back at the start edge before the browser paints.
  useLayoutEffect(() => { if (key) place() }, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- place reads the latest refs

  useEffect(() => {
    const el = scroller.current
    if (!el || !key) return
    const settle = () => {
      const { drawn: days, start: at, busy: held, onSettle: go } = latest.current
      // Held: kept until the drag or the placement ends. Span drags mark the body (spanDrag).
      pending.current = held || document.body.hasAttribute('data-span-dragging')
      if (pending.current) return
      const i = settledIndex(el.scrollLeft, columnWidth(el, days.length), days.length)
      if (i !== at && days[i]) go(days[i])
    }
    settleRef.current = settle
    // A span drag ends without a render here: take a held settle on the next frame after it lets go.
    const released = () => { if (pending.current) requestAnimationFrame(() => { if (pending.current) settle() }) }
    window.addEventListener('pointerup', released)
    window.addEventListener('pointercancel', released)
    // Columns change width with the window: keep the same first day in view.
    const resize = new ResizeObserver(() => place())
    resize.observe(el)
    if ('onscrollend' in window) {
      el.addEventListener('scrollend', settle)
      return () => { el.removeEventListener('scrollend', settle); resize.disconnect(); window.removeEventListener('pointerup', released); window.removeEventListener('pointercancel', released) }
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const scrolled = () => { clearTimeout(timer); timer = setTimeout(settle, SETTLE_MS) }
    el.addEventListener('scroll', scrolled, { passive: true })
    return () => { clearTimeout(timer); el.removeEventListener('scroll', scrolled); resize.disconnect(); window.removeEventListener('pointerup', released); window.removeEventListener('pointercancel', released) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- reads the latest values through the ref

  // A drag or a placement ended with a settled scroll held: take it now.
  useEffect(() => { if (!busy && pending.current) settleRef.current() }, [busy])
}

/**
 * Week's start once a scroll settled on another day (calendar-scroll-days): Week then shows
 * the seven days from it, until Today, a picked date or another view gives it a date of
 * its own. Kept for the page, not stored.
 */
let freeWeekStart: string | null = null
const listeners = new Set<() => void>()
resettable('scrollDays.freeWeekStart', () => { freeWeekStart = null })
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Go to `date`; a week scrolled onto it (`week`) keeps starting there. Returns the date. */
export function settleOn(date: string, week: boolean): string {
  const next = week ? date : null
  if (next !== freeWeekStart) {
    freeWeekStart = next
    // The route may not change (the same day), so the period re-reads it here.
    for (const fn of listeners) fn()
  }
  return date
}

/** The start one period on or back from `period`, a scrolled week staying free of its weekday. */
export function stepPeriod(period: readonly string[], dir: 1 | -1, scrolledWeek: boolean): string {
  return settleOn(addDaysISO(period[0], period.length * dir), scrolledWeek)
}

/**
 * The period shown (`period`) and the days drawn (`dates`): the time grid draws as many days
 * again on each side, to scroll into; the agenda only the period. A week a scroll settled on
 * starts on that day; any other date starts on the preferred weekday.
 */
export function useCalendarPeriod(mode: string, span: number, anchor: string, weekStart: number, agenda: boolean) {
  const free = useSyncExternalStore(subscribe, () => freeWeekStart)
  // The agenda keeps its weeks on the preferred weekday; a scrolled start is the grid's.
  const scrolledWeek = mode === 'week' && span === 7 && !agenda && free === anchor
  // A scrolled start lasts for this visit and this view: leaving the Calendar or switching view drops it.
  useEffect(() => () => { settleOn(anchor, false) }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps -- on leaving the view only
  const period = useMemo(() => (mode === 'days' || span < 7 || scrolledWeek ? daysFrom(anchor, span) : weekDates(anchor, weekStart)), [mode, span, anchor, weekStart, scrolledWeek])
  const dates = useMemo(() => (agenda ? period : drawnDays(period)), [agenda, period])
  return { period, dates, scrolledWeek }
}
