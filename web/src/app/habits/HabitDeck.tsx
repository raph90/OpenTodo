// Today's habits on a narrow list as one stacked deck (OpenSpec change today-habit-deck D1, D2):
// the top card at the list's width with two peeking behind it; a sideways swipe sends it to the
// back of the pile and Previous brings the last one back, round the whole pile. It starts with the
// habits still due before those kept, skipped or failed today, and a card that settles goes to the back. The order is
// the device's own (never written), kept until the app reloads or the day changes. The top card is
// the strip's own card, so its ring checks in with Undo and the rest of it opens the habit.
import { type ReactNode, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { t } from '../../lib/i18n'
import { resettable } from '../../lib/moduleState'

/** The pile's order on one day, top first. */
let saved: { day: string; ring: string[]; settled: string } = { day: '', ring: [], settled: '' }
resettable('habits.deckOrder', () => { saved = { day: '', ring: [], settled: '' } })

/** Sideways travel (px) from which a touch is held for the swipe, before the browser can pan. */
const SIDEWAYS_HOLD_PX = 4
/** Past this share of the card's width, or a flick, a swipe sends the card back (D2). */
const SEND_SHARE = 0.35
const FLICK_PX_PER_MS = 0.6
const LOCK_PX = 8
/** A flick still travels this far: a nudge settles back. */
const FLICK_MIN_PX = 32

export interface DeckCard { id: string; settled: boolean; title: string }

/**
 * The deck's order (D1): the pile as it stands (`ring`, top first), then any card not in it yet,
 * those still due before those settled. An empty pile is the strip's order, due first.
 */
export function deckOrder(cards: readonly DeckCard[], ring: readonly string[]): DeckCard[] {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const known = ring.flatMap((id) => byId.get(id) ?? [])
  const rest = cards.filter((c) => !ring.includes(c.id))
  return [...known, ...rest.filter((c) => !c.settled), ...rest.filter((c) => c.settled)]
}

/** The pile turned one card on (the top to the back) or back (the last to the top). */
export function turnDeck(ids: readonly string[], dir: 1 | -1): string[] {
  if (ids.length < 2) return [...ids]
  return dir === 1 ? [...ids.slice(1), ids[0]] : [ids[ids.length - 1], ...ids.slice(0, -1)]
}

/** The deck's count: "4 left", or "All done" once nothing is left today. */
export function deckCount(cards: readonly DeckCard[]): string {
  const left = cards.filter((c) => !c.settled).length
  return left ? t('{n} left', { n: left }) : t('All done')
}

export function HabitDeck({ cards, today, render, lift }: {
  cards: readonly DeckCard[]
  today: string
  /** One card as the strip draws it, at the deck's width. */
  render: (id: string) => ReactNode
  /** The top card's hold: placing it into the day (today-habit-deck D5); undefined lifts nothing. */
  lift?: (id: string, e: ReactPointerEvent, onLift: () => void) => void
}) {
  const [ring, setRing] = useState<string[]>(() => (saved.day === today ? saved.ring : []))
  const order = deckOrder(cards, ring)
  const top = order[0]
  const commit = (next: string[]) => {
    saved = { day: today, ring: next, settled: wasSettled.current }
    setRing(next)
  }
  // A card that settles today (kept, skipped, failed) goes to the back, so the next one due is on top.
  const settled = cards.filter((c) => c.settled).map((c) => c.id).join()
  // Seen last time the deck was open today, so a check-in made elsewhere still sends its card back.
  const wasSettled = useRef(saved.day === today ? saved.settled : settled)
  useEffect(() => {
    const before = new Set(wasSettled.current.split(','))
    wasSettled.current = settled
    if (saved.day === today) saved = { ...saved, settled }
    const fresh = settled ? settled.split(',').filter((id) => !before.has(id)) : []
    if (!fresh.length) return
    const ids = deckOrder(cards, ring).map((c) => c.id)
    commit([...ids.filter((id) => !fresh.includes(id)), ...fresh])
  })
  const [dx, setDx] = useState(0)
  const drag = useRef<{ x: number; y: number; t: number; locked: boolean; dead: boolean; width: number } | null>(null)
  const swipedNow = useRef(false)
  const [said, setSaid] = useState('')
  const topEl = useRef<HTMLUListElement>(null)
  // WebKit (iOS) takes a sideways drag for its own pan once the card overhangs the page on
  // the right, and cancels the pointer: the card sprang back from a right swipe. Holding
  // the touch from its first clearly sideways move keeps it the deck's, as the edge swipe
  // does (edgeSwipe.ts, GitHub issue 2280). Touch events, since only they can be prevented.
  const topId = top?.id
  useEffect(() => {
    const el = topEl.current
    if (!el) return
    let x0 = 0, y0 = 0
    const start = (ev: TouchEvent) => { const p = ev.touches[0]; if (p) { x0 = p.clientX; y0 = p.clientY } }
    const hold = (ev: TouchEvent) => {
      const p = ev.touches[0]
      const d = drag.current
      if (!p || ev.touches.length > 1 || !d || d.dead || !ev.cancelable) return
      const mx = Math.abs(p.clientX - x0), my = Math.abs(p.clientY - y0)
      if (d.locked || (mx >= SIDEWAYS_HOLD_PX && mx > 2 * my)) ev.preventDefault()
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', hold, { passive: false })
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', hold) }
  }, [topId])
  if (!top) return null
  const step = (dir: 1 | -1) => {
    if (order.length < 2) return
    const next = turnDeck(order.map((c) => c.id), dir)
    commit(next)
    const now = deckOrder(cards, next)[0]
    setSaid(`${now.title}, ${deckCount(cards)}`)
  }
  const down = (e: ReactPointerEvent<HTMLUListElement>) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), locked: false, dead: false, width: e.currentTarget.clientWidth || 300 }
    swipedNow.current = false
    // Lifted for placing, the press is no longer a swipe (D2).
    lift?.(top.id, e, () => { if (drag.current) drag.current.dead = true; setDx(0) })
  }
  const move = (e: ReactPointerEvent<HTMLUListElement>) => {
    const d = drag.current
    if (!d || d.dead) return
    const mx = e.clientX - d.x
    const my = e.clientY - d.y
    if (!d.locked) {
      // The first clear direction decides: sideways is a swipe, up or down scrolls the list (D2).
      if (Math.abs(my) > LOCK_PX && Math.abs(my) >= Math.abs(mx)) { d.dead = true; return }
      if (Math.abs(mx) <= LOCK_PX) return
      d.locked = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    setDx(mx)
  }
  const up = (e: ReactPointerEvent<HTMLUListElement>) => {
    const d = drag.current
    drag.current = null
    // Handed over to placing (a lift), the press is no swipe.
    if (!d?.locked || d.dead) { setDx(0); return }
    swipedNow.current = true
    const mx = e.clientX - d.x
    const speed = Math.abs(mx) / Math.max(1, performance.now() - d.t)
    setDx(0)
    if (Math.abs(mx) > d.width * SEND_SHARE || (speed > FLICK_PX_PER_MS && Math.abs(mx) >= FLICK_MIN_PX)) step(1)
  }
  const keys = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  }
  const behind = order.slice(1, 3)
  return (
    <div role="group" className="relative" data-habit-deck tabIndex={0} onKeyDown={keys} aria-roledescription={t('deck')}
      aria-label={`${t('Habits')}, ${deckCount(cards)}`}
      // Space for the two cards peeking out under the top one.
      style={{ paddingBottom: `${behind.length * 0.625}rem` }}>
      {behind.map((c, i) => (
        <ul key={c.id} aria-hidden inert data-deck-behind={c.id}
          className="pointer-events-none absolute inset-x-0 top-0 [&>li]:max-w-none"
          style={{ transform: `translateY(${(i + 1) * 0.625}rem) scale(${1 - (i + 1) * 0.06})`, zIndex: -1 - i, opacity: 1 - (i + 1) * 0.15 }}>
          {render(c.id)}
        </ul>
      ))}
      <ul key={top.id} ref={topEl} data-deck-top={top.id} data-drag-id="habit-deck"
        className={`relative touch-pan-y select-none [&>li]:max-w-none ${dx === 0 ? 'transition-transform duration-(--duration-ui)' : ''}`}
        style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 40}deg)` : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDx(0) }}
        // A swipe ends without opening the habit or checking it in.
        onClickCapture={(e) => { if (swipedNow.current) { e.preventDefault(); e.stopPropagation(); swipedNow.current = false } }}>
        {render(top.id)}
      </ul>
      {order.length > 1 && (
        <div className="sr-only">
          <button type="button" onClick={() => step(-1)} data-deck-previous>{t('Previous habit')}</button>
          <button type="button" onClick={() => step(1)} data-deck-next>{t('Next habit')}</button>
        </div>
      )}
      <span className="sr-only" aria-live="polite" data-deck-said>{said}</span>
    </div>
  )
}
