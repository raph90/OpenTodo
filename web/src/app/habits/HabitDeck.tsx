// Today's habits on a narrow list as one stacked deck (OpenSpec change today-habit-deck D1, D2):
// the top card at the list's width with two peeking behind it; a sideways swipe sends it to the
// back of the pile, the habits still due before those kept, skipped or failed today. The order is
// the device's own (never written), kept until the app reloads or the day changes. The top card is
// the strip's own card, so its ring checks in with Undo and the rest of it opens the habit.
import { type ReactNode, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { t } from '../../lib/i18n'
import { resettable } from '../../lib/moduleState'

/** The swiped order of one day: the ids sent to the back, last swiped last. */
let swiped: { day: string; back: string[] } = { day: '', back: [] }
resettable('habits.deckOrder', () => { swiped = { day: '', back: [] } })

/** Past this share of the card's width, or a flick, a swipe sends the card back (D2). */
const SEND_SHARE = 0.35
const FLICK_PX_PER_MS = 0.6
const LOCK_PX = 8
/** A flick still travels this far: a nudge settles back. */
const FLICK_MIN_PX = 32

export interface DeckCard { id: string; settled: boolean; title: string }

/**
 * The deck's order (D1): the habits still due first, then those settled today, each in the strip's
 * order with the ones swiped to the back after the rest, in the order they were swiped.
 */
export function deckOrder(cards: readonly DeckCard[], back: readonly string[]): DeckCard[] {
  const by = (list: readonly DeckCard[]) => {
    const rank = new Map(back.map((id, i) => [id, i]))
    return [...list.filter((c) => !rank.has(c.id)), ...list.filter((c) => rank.has(c.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)]
  }
  return [...by(cards.filter((c) => !c.settled)), ...by(cards.filter((c) => c.settled))]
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
  const [back, setBack] = useState<string[]>(() => (swiped.day === today ? swiped.back : []))
  const order = deckOrder(cards, back)
  const top = order[0]
  const [dx, setDx] = useState(0)
  const drag = useRef<{ x: number; y: number; t: number; locked: boolean; dead: boolean; width: number } | null>(null)
  const swipedNow = useRef(false)
  const [said, setSaid] = useState('')
  if (!top) return null
  const commit = (next: string[]) => {
    swiped = { day: today, back: next }
    setBack(next)
  }
  const step = (dir: 1 | -1) => {
    if (order.length < 2) return
    const next = dir === 1
      ? [...back.filter((id) => id !== top.id), top.id]
      : (() => { const last = order[order.length - 1]; return back.filter((id) => id !== last.id) })()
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
    if (!d?.locked) { setDx(0); return }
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
      <ul key={top.id} data-deck-top={top.id} data-drag-id="habit-deck"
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
