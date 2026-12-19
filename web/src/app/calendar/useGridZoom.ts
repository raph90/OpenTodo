// Ctrl/⌘ + wheel and a two-finger pinch over the Day/Week grid change its hour height, keeping
// the minute under the pointer in place (fork: calendar-zoom Z4–Z6). Persist the hour height locally (upstream #2889).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { GridPrefs } from '../../lib/calendar'
import { readGridPrefs } from '../../lib/liveData'
import { saveGridPrefs } from '../../lib/localData'
import { act } from '../actionError'
import { setPinching } from './hold'
import { anchoredScrollTop, clampScale, minuteAtPointer, pinchScale, wheelScale } from '../../lib/gridScale'

type Anchor = { minute: number; scale: number; top: number }

function anchorAt(el: HTMLElement, scale: number, clientY?: number): Anchor | undefined {
  const gutter = el.querySelector<HTMLElement>('[data-hour-gutter]')
  if (!gutter) return
  const y = clientY ?? el.getBoundingClientRect().top + el.clientHeight / 2
  return { minute: minuteAtPointer(y, gutter.getBoundingClientRect().top, scale), scale, top: el.scrollTop }
}

/** `busy` says a calendar drag is under way: its grab offset is in pixels of the scale it began at, so nothing zooms. */
export function useGridZoom(scroller: RefObject<HTMLDivElement | null>, prefs: GridPrefs, enabled: boolean, mode: string, busy?: RefObject<() => boolean>) {
  const { hourHeight, startHour } = prefs
  const [scale, setScale] = useState(hourHeight / 60)
  const live = useRef(scale)
  live.current = scale
  const pending = useRef<{ anchor: Anchor; rendered: number } | null>(null)

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const saved = useRef(hourHeight)
  useEffect(() => () => clearTimeout(timer.current), [])

  const zoomTo = useCallback((next: number, target?: number | Anchor, persist = true) => {
    const el = scroller.current
    const old = live.current
    const s = clampScale(next)
    if (s === old || busy?.current()) return
    if (el && !pending.current) {
      // Only the first event in a burst sees the rendered scale and unclamped scroll position.
      const anchor = typeof target === 'object' ? target : anchorAt(el, old, target)
      if (anchor) pending.current = { anchor, rendered: old }
    }
    live.current = s // several wheel events can arrive before a render: let them compound
    // Back on the scale the DOM shows: React will not re-render, so no anchor may be left for the next zoom.
    if (s === pending.current?.rendered) pending.current = null
    setScale(s)
    if (!persist) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      saved.current = Math.round(s * 60)
      act(readGridPrefs().then((prefs) => saveGridPrefs({ ...prefs, hourHeight: saved.current })))
    }, 400)
  }, [scroller, busy])

  // Hydrate the stored height without writing it back or moving the grid's top time.
  useEffect(() => {
    if (hourHeight === saved.current) return
    saved.current = hourHeight
    clearTimeout(timer.current)
    zoomTo(hourHeight / 60, scroller.current?.getBoundingClientRect().top, false)
  }, [hourHeight, scroller, zoomTo])

  // After the grid has redrawn at the new scale, move the scroll so the anchored minute is where it was.
  useLayoutEffect(() => {
    const el = scroller.current, p = pending.current
    if (!el || !p) return
    pending.current = null
    const { top, minute, scale: initial } = p.anchor
    el.scrollTop = anchoredScrollTop(top, minute, initial, scale)
  }, [scale, scroller])

  useEffect(() => {
    const el = scroller.current
    if (!el || !enabled) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      // In pixels whatever the wheel reports: a line is 16 px, a page the grid's height (calendar-zoom follow-ups).
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY
      zoomTo(wheelScale(live.current, px), e.clientY)
    }
    const touches = new Map<number, { x: number; y: number }>()
    let start: { dist: number; scale: number; anchor?: Anchor } | null = null
    const dist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    // Safari trackpads use gesture events. A touch pinch already has pointer events.
    let from = 0
    const gestureStart = (event: Event) => {
      event.preventDefault()
      from = touches.size ? 0 : live.current
    }
    const gestureChange = (event: Event) => {
      event.preventDefault()
      const g = event as Event & { scale: number; clientY: number }
      if (from && !touches.size && Number.isFinite(g.scale)) zoomTo(from * g.scale, g.clientY)
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // A pinch: the first finger's long press must not open "Add here" mid-gesture (Z8).
      if (touches.size === 2) {
        // Fingers move in separate events. Keep their first midpoint across redraws.
        const [a, b] = [...touches.values()]
        start = { dist: dist(), scale: live.current, anchor: anchorAt(el, live.current, (a.y + b.y) / 2) }
        setPinching(true)
      }
    }
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (start && touches.size === 2) {
        zoomTo(pinchScale(start.scale, start.dist, dist()), start.anchor)
      }
    }
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (touches.size < 2 && start) { start = null; setPinching(false) }
    }
    // `pan-x pan-y` still lets a pinch that pans become a native scroll, which cancels its pointers.
    // Installed before any gesture (iOS reads the listeners at touchstart, as edgeSwipe.ts) and
    // preventing only while two fingers are down, so one finger still scrolls.
    const hold = (e: TouchEvent) => { if (touches.size >= 2) e.preventDefault() }
    el.addEventListener('gesturestart', gestureStart)
    el.addEventListener('gesturechange', gestureChange)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', hold, { passive: false })
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    // On the window: a finger lifted outside the grid must not stay counted as down.
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      if (start) setPinching(false)
      el.removeEventListener('gesturestart', gestureStart)
      el.removeEventListener('gesturechange', gestureChange)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', hold)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [scroller, enabled, zoomTo])

  // Only reset on changing the view or its start hour, not during a gesture.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = enabled ? Math.max(0, startHour * 60 * live.current - 8) : 0
  }, [startHour, mode, enabled, scroller])

  return { scale, zoomTo }
}
