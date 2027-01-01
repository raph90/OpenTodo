// Events of calendars in Day, Week, Plan and Month (OpenSpec changes calendar-feeds D8,
// calendar-events-all-views and calendar-event-edits). Chips and rows are buttons that open a
// popover with the summary, time, location and calendar name; for an event of a connected
// calendar the popover holds the editor or says why it cannot be changed (loaded on open,
// outside the first load). The grid's event blocks are calendar/EventBlock.tsx.
import { Dialog, hueFor, Icon, Popover } from '../ui'
import { Suspense, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { lazy } from '../lib/lazy'
import { formatTime as toHHMM } from '../lib/calendar'
import { formatShort, formatTime as formatWallTime, localDueOf, logicalToday } from '../lib/dates'
import { useRoute } from './router'
import type { CalendarEvent, CalendarSubscription, CalendarWhen } from '../lib/types'
import { t } from '../lib/i18n'
import { formatMinutes } from '../lib/duration'
import { claimsReveal, revealedEvent } from '../lib/eventSearch'

/** Wall time of a timed point in the viewer's zone ("10:00"), or the date for all-day points. */
function whenText(p: CalendarWhen, zone?: string): string {
  if (!p.time) return formatShort(p.date)
  const local = p.tz ? localDueOf({ date: p.date, time: p.time, tz: p.tz }, zone) : { date: p.date, time: p.time }
  return formatWallTime(local.time ?? p.time)
}

/** "10:00 to 11:00", or "All day" for all-day events. */
export function eventTimeText(ev: CalendarEvent, zone?: string): string {
  if (ev.allDay) return t('All day')
  return `${whenText(ev.start, zone)} to ${whenText(ev.end, zone)}`
}

export function eventLabel(ev: CalendarEvent, sub: CalendarSubscription | undefined, zone?: string): string {
  return [ev.summary || t('Busy'), eventTimeText(ev, zone), ev.location, sub?.name].filter(Boolean).join(', ')
}

function EventDetails({ ev, sub, zone, onDone, actions }: { actions?: ReactNode; ev: CalendarEvent; sub?: CalendarSubscription; zone?: string; onDone?: () => void }) {
  return (
    <div className="space-y-1 text-body" data-event-details>
      <p className="font-medium text-strong max-sm:hidden">{ev.summary || t('Busy')}</p>
      <p className="flex items-center gap-1.5 text-meta text-muted"><Icon name="clock" size="xs" />{eventTimeText(ev, zone)}</p>
      {ev.location && <p className="truncate ps-[18px] text-meta text-muted">{ev.location}</p>}
      {sub && (
        <p className="flex items-center gap-1.5 text-meta text-muted">
          <span className="h-2 w-2 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(sub.color)} aria-hidden />{sub.name}
        </p>
      )}
      {ev.free && <p className="text-meta text-faint">{t('Shown as free')}</p>}
      {ev.access
        ? <Suspense fallback={null}><EventEditor ev={ev} zone={zone} onDone={onDone} /></Suspense>
        : <p className="text-meta text-faint">{t('From a subscribed calendar. Edit it in its own app.')}</p>}
      <Suspense fallback={null}><EventPeople ev={ev} onDone={onDone} /></Suspense>
      {ev.link && <Suspense fallback={null}><EventTasks ev={ev} onDone={onDone} /></Suspense>}
      <Suspense fallback={null}><HideEventActions ev={ev} onDone={onDone} />{actions}</Suspense>
    </div>
  )
}

/** The editor of an event of a connected calendar (calendar-event-edits D7), loaded when a popover opens. */
const EventEditor = lazy(() => import('./calendar/EventEditor'))
/** Hide this event, or every one of a repeating event (fork: hide-events), loaded when a popover opens. */
const HideEventActions = lazy(() => import('./calendar/HideEvent').then((m) => ({ default: m.HideEventActions })))

/** How long a touch holds an event before its popover opens (fork: hide-events), as a habit's long press. */
const LONG_PRESS_MS = 500

/** The saved people in the event and what is open with them (people-in-meetings D4), loaded when a popover opens. */
const EventPeople = lazy(() => import('./calendar/EventPeople'))

/** The tasks that follow the event and Add task (event-linked-tasks D4), loaded when a popover opens. */
const EventTasks = lazy(() => import('./calendar/EventTasks'))

/** An event's details popover, anchored to the button that toggles it. */
export function useEventDetails(ev: CalendarEvent, sub?: CalendarSubscription, zone?: string, actions?: (close: () => void) => ReactNode, day?: string) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const reveal = revealedEvent.use()
  const route = useRoute()
  useEffect(() => {
    if (!reveal) return
    // A block that cannot take the request closes its details (another event, or this one on
    // another day), so dismissing the ones that open does not uncover them.
    if (!claimsReveal(reveal, ev.id, route, logicalToday(), day)) { setOpen(false); return }
    // Claimed once, on the chosen day: every mounted block of a multi-day event sees the request, the first there takes it.
    if (revealedEvent.get() !== reveal) return
    revealedEvent.set(null)
    ref.current?.scrollIntoView?.({ block: 'center' })
    setOpen(true)
  }, [reveal, ev.id, route, day])
  const popover = (
    <Popover open={open} onClose={close} anchor={ref} label={ev.summary || t('Event')} width="sm:w-80" className="p-3 max-sm:px-4" align="start">
      <EventDetails ev={ev} sub={sub} zone={zone} onDone={close} actions={open && actions?.(close)} />
    </Popover>
  )
  const toggle = () => setOpen((o) => !o)
  // A long press on a touch screen, or a right-click, opens the same popover with its Hide
  // actions (fork: hide-events); the click that ends a long press is not a toggle.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const long = useRef(false)
  const stopPress = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
  const press = {
    onPointerDown: (e: PointerEvent) => {
      e.stopPropagation()
      long.current = false
      if (e.pointerType === 'touch') timer.current = setTimeout(() => { long.current = true; timer.current = null; setOpen(true) }, LONG_PRESS_MS)
    },
    onPointerUp: stopPress, onPointerCancel: stopPress, onPointerLeave: stopPress,
    onContextMenu: (e: MouseEvent) => { e.preventDefault(); stopPress(); setOpen(true) },
  }
  const click = () => { if (long.current) { long.current = false; return } toggle() }
  // A block, chip or row: read-only, never a drag source (the grid's pointer handling never sees it).
  const trigger = {
    ref, type: 'button' as const, 'aria-haspopup': 'dialog' as const,
    'data-free': ev.free || undefined, 'data-hue': hueFor(sub?.color),
    ...press, onClick: click,
  }
  return { ref, open, toggle, click, press, trigger, popover }
}

/** One all-day or multi-day event in a day's all-day strip. */
export function EventChip({ ev, sub, zone, day }: { ev: CalendarEvent; sub?: CalendarSubscription; zone?: string; day?: string }) {
  const details = useEventDetails(ev, sub, zone, undefined, day)
  return (
    <>
      <button
        {...details.trigger}
        data-event-chip={ev.id}
        aria-label={eventLabel(ev, sub, zone)}
        className={`flex w-full min-w-0 items-center gap-1 px-1.5 py-0.5 text-start text-hint ${ev.free ? 'rounded-chip border border-dashed border-hue-solid text-hue' : 'ui-block--outline'} focus-visible:outline-2 focus-visible:outline-focus`}
      >
        <span className="truncate">{ev.summary || t('Busy')}</span>
      </button>
      {details.popover}
    </>
  )
}

/** Where an event row sits: a Plan column, the phone's Week agenda (44 px rows) or a Month cell. */
export type EventRowVariant = 'plan' | 'agenda' | 'cell'

const ROW_CLASS: Record<EventRowVariant, string> = {
  plan: 'min-h-6 gap-1 px-1 py-0.5 text-meta',
  agenda: 'min-h-11 gap-2 px-2 py-1 text-body',
  cell: 'min-h-6 gap-1 px-1 py-0.5 text-meta',
}

/**
 * One event as a row (planner-view D3, calendar-events-all-views): time, summary and,
 * in the Plan and the Week agenda, the minutes inside this day, in the calendar's
 * colour; an all-day event (no `start`) says "all day" in the agenda. Read-only,
 * reachable with Tab, Enter opens the same details.
 */
export function EventRow({ ev, start, end, sub, zone, variant = 'plan' }: { ev: CalendarEvent; start?: number; end?: number; sub?: CalendarSubscription; zone?: string; variant?: EventRowVariant }) {
  const details = useEventDetails(ev, sub, zone)
  const timed = start !== undefined
  const time = timed ? formatWallTime(toHHMM(start)) : t('all day')
  const length = timed && variant !== 'cell' ? formatMinutes(Math.max(0, (end ?? start) - start)) : ''
  return (
    <>
      <button
        {...details.trigger}
        data-plan-event={variant === 'plan' ? ev.id : undefined}
        data-agenda-event={variant === 'agenda' ? ev.id : undefined}
        data-month-event={variant === 'cell' ? ev.id : undefined}
        onClick={(e) => { e.stopPropagation(); details.click() }}
        className={`flex w-full min-w-0 items-center text-start ${ROW_CLASS[variant]} ${variant === 'cell' ? 'ui-month-line' : ev.free ? 'rounded-chip border border-dashed border-hue-solid text-hue' : 'ui-block ui-block--row ui-block--event'} focus-visible:outline-2 focus-visible:outline-focus`}
      >
        {/* Named by its visible content (WCAG 2.5.3 Label in Name); the location and calendar are not shown, so they follow as hidden text. */}
        {variant === 'cell' ? <span aria-hidden className="ui-month-square" /> : !ev.free && <span aria-hidden className="ui-block-dot" />}
        {(timed || variant === 'agenda') && <span className={`shrink-0 tabular-nums ${variant === 'agenda' ? 'w-14 text-meta' : variant === 'cell' ? 'text-faint' : ''}`}>{time}</span>}
        <span className={`min-w-0 flex-1 truncate ${variant === 'cell' ? '' : 'font-medium'}`}>{ev.summary || t('Busy')}</span>
        {length && <span className="shrink-0 text-hint tabular-nums">{length}</span>}
        {(ev.location || sub?.name) && <span className="sr-only">{`, ${[ev.location, sub?.name].filter(Boolean).join(', ')}`}</span>}
      </button>
      {details.popover}
    </>
  )
}

/**
 * The details of the event Search opened when none of its blocks is drawn (an all-day strip past
 * its cap, a folded strip, an overflowed day): claimed after the blocks, whose effects run first.
 */
export function RevealedEventFallback({ events, subMap, zone }: { events: readonly CalendarEvent[]; subMap: Map<string, CalendarSubscription>; zone?: string }) {
  const reveal = revealedEvent.use()
  const route = useRoute()
  const [open, setShown] = useState<{ ev: CalendarEvent; at: string } | null>(null)
  // Shown only on the view it opened on: going elsewhere (Go to Calendar (Week)) closes it.
  const at = `${route.view}:${(route as { date?: string }).date ?? ''}`
  const shown = open && open.at === at ? open.ev : null
  // Cleared, not only hidden: coming back to the same day must not reopen it without a new reveal.
  useEffect(() => { setShown((s) => (s && s.at !== at ? null : s)) }, [at])
  // Another event revealed closes this one, whichever block or dialog then opens it.
  useEffect(() => { if (reveal) setShown((s) => (s && s.ev.id !== reveal.id ? null : s)) }, [reveal])
  const ev = reveal && claimsReveal(reveal, reveal.id, route, logicalToday()) ? events.find((e) => e.id === reveal.id) : undefined
  useEffect(() => {
    if (!ev) return
    const frame = requestAnimationFrame(() => {
      if (revealedEvent.get() !== reveal) return
      revealedEvent.set(null)
      setShown({ ev, at })
    })
    return () => cancelAnimationFrame(frame)
  }, [ev, reveal, at])
  if (!shown) return null
  return (
    <Dialog title={shown.summary || t('Event')} onClose={() => setShown(null)} data-revealed-event>
      {/* Keyed by the event: choosing another one remounts the editor, whose fields start from the event. */}
      <EventDetails key={shown.id} ev={shown} sub={subMap.get(shown.subscriptionId)} zone={zone} onDone={() => setShown(null)} />
    </Dialog>
  )
}
