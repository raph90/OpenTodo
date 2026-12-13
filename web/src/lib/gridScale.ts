// The time grid's zoom (fork: calendar-zoom, fork/plans/2026-12-11-calendar-zoom-design.md):
// the hour height as px per minute, and the maths that keeps the pointer's minute in place.
// lib never imports app (web layering): grid.ts's PX_PER_MIN is defined from DEFAULT_SCALE instead.

import { DEFAULT_GRID_PREFS, MAX_HOUR_PX, MIN_HOUR_PX } from './calendar'

export const MIN_SCALE = MIN_HOUR_PX / 60
export const MAX_SCALE = MAX_HOUR_PX / 60
/** Upstream's 48 px an hour. */
export const DEFAULT_SCALE = DEFAULT_GRID_PREFS.hourHeight / 60

export function clampScale(s: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))
}

/** One wheel event with Ctrl/⌘ (Z4): a mouse notch (|deltaY| ≈ 100) is 10 %; a trackpad pinch's small deltas move a little. */
export function wheelScale(scale: number, deltaY: number): number {
  return clampScale(scale * 1.1 ** (-deltaY / 100))
}

/** A two-finger pinch (Z5): the start scale times how far the fingers have spread. */
export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  return startDistance > 0 ? clampScale((startScale * distance) / startDistance) : clampScale(startScale)
}

/** The menu items (Z7). */
export function stepScale(scale: number, dir: 'in' | 'out'): number {
  return clampScale(dir === 'in' ? scale * 1.25 : scale / 1.25)
}

/** The minute of the day under a screen y, given the grid's top on screen. */
export function minuteAtPointer(clientY: number, gridTop: number, scale: number): number {
  return (clientY - gridTop) / scale
}

/** The scroll offset that keeps `minute` at the same screen y after the scale changes (Z6). */
export function anchoredScrollTop(scrollTop: number, minute: number, oldScale: number, newScale: number): number {
  return Math.max(0, scrollTop + minute * (newScale - oldScale))
}
