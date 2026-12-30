// @vitest-environment happy-dom
// Pull down on the page (OpenSpec changes pull-to-sync, pull-down-search): a pull from the
// top opens Search with a field focused for the keyboard and asks for a sync once, quietly;
// a device that cannot sync says so, and nothing reloads.
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flush as flushPromises, render, waitFor } from '../ui/test-utils'
import { actionToast, hideActionToast } from './bulk/toastStore'
import { PULL } from './pullGesture'
import { pulledSearchClosed } from './pullHold'
import { pullSearchRequest } from './signals'

const sync = vi.hoisted(() => ({
  calls: 0,
  settle: [] as (() => void)[],
  snapshot: { state: 'idle', error: null as string | null },
}))
vi.mock('../lib/sync', () => ({
  syncNow: () => new Promise<void>((resolve) => { sync.calls++; sync.settle.push(resolve) }),
  syncSnapshot: () => sync.snapshot,
}))

import PullToSync, { pullNotice } from './PullToSync'

const touchEvent = (type: string, points: { x: number; y: number }[]) => {
  const e = new Event(type, { bubbles: true, cancelable: true }) as Event & { touches: unknown[] }
  e.touches = points.map((p) => ({ identifier: 1, clientX: p.x, clientY: p.y }))
  return e
}

/** A finger down on the list at `from`, moved through `ys`, and lifted. */
function pull(row: Element, ys: number[], lift = true) {
  row.dispatchEvent(touchEvent('touchstart', [{ x: 180, y: 100 }]))
  for (const y of ys) window.dispatchEvent(touchEvent('touchmove', [{ x: 180, y }]))
  if (lift) window.dispatchEvent(touchEvent('touchend', []))
}

async function mount() {
  const scroller = createRef<HTMLDivElement>()
  const r = await render(<><PullToSync scroller={scroller} /><div ref={scroller} id="content"><div data-row>Buy milk</div></div></>)
  const mark = r.container.querySelector<HTMLElement>('[data-pull-sync] .rounded-full')!
  return { ...r, row: r.container.querySelector('[data-row]')!, mark }
}

const reload = vi.fn()
const originalMatchMedia = window.matchMedia
let searches = 0
let unsubscribe = () => {}
beforeEach(() => {
  searches = 0
  unsubscribe = pullSearchRequest.subscribe(() => { pullSearchRequest.take(); searches++ })
  sync.calls = 0
  sync.settle = []
  sync.snapshot = { state: 'idle', error: null }
  vi.stubGlobal('location', { ...window.location, reload })
})
afterEach(() => {
  unsubscribe()
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  hideActionToast()
  delete window.opentodoShell
  window.matchMedia = originalMatchMedia
  vi.unstubAllGlobals()
  reload.mockClear()
})

describe('pull to sync', () => {
  it('opens Search on a pull past the threshold, holds the keyboard with a focused field, and syncs once without the mark', async () => {
    const p = await mount()
    pull(p.row, [140, 220], false)
    // The mark follows the finger, damped.
    expect(p.mark.style.transform).toBe(`translateY(${120 * PULL.resistance}px)`)
    expect(p.mark.hasAttribute('data-armed')).toBe(false)
    window.dispatchEvent(touchEvent('touchmove', [{ x: 180, y: 300 }]))
    expect(p.mark.hasAttribute('data-armed')).toBe(true)
    expect(sync.calls).toBe(0)
    window.dispatchEvent(touchEvent('touchend', []))
    expect(searches).toBe(1)
    expect(sync.calls).toBe(1)
    // A field took the focus inside the gesture, so the phone raises its keyboard for Search.
    expect(document.activeElement?.tagName).toBe('INPUT')
    // The mark goes at once: the sync runs without it.
    expect(p.mark.style.transform).toBe('translateY(0px)')
    // A second pull while it runs opens Search again and asks for no second sync.
    pull(p.row, [300])
    expect(searches).toBe(2)
    expect(sync.calls).toBe(1)
    sync.settle[0]()
    await waitFor(() => sync.settle.length === 1, 'settled')
    expect(actionToast()).toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })

  it('does nothing on a short pull', async () => {
    const p = await mount()
    pull(p.row, [140, 180])
    expect(sync.calls).toBe(0)
    expect(searches).toBe(0)
    expect(p.mark.style.transform).toBe('translateY(0px)')
  })

  it('says Offline with the sync status wording and changes nothing', async () => {
    sync.snapshot = { state: 'offline', error: null }
    const p = await mount()
    pull(p.row, [300])
    expect(sync.calls).toBe(1)
    sync.settle[0]()
    pulledSearchClosed()
    await waitFor(() => actionToast()?.label === 'Offline', 'the Offline toast')
    expect(reload).not.toHaveBeenCalled()
  })

  // The pulled Search covers the toasts, so the notice waits until it closes, also when
  // the sync ends while the bar is still loading and nothing of it is on the page yet.
  it('holds the Offline notice from the pull until the pulled Search closes', async () => {
    sync.snapshot = { state: 'offline', error: null }
    const p = await mount()
    pull(p.row, [300])
    sync.settle[0]()
    await flushPromises()
    expect(document.querySelector('[data-pulled-search]')).toBeNull()
    expect(actionToast()).toBeNull()
    pulledSearchClosed()
    await waitFor(() => actionToast()?.label === 'Offline', 'the Offline toast after Search closed')
  })

  it('names why a sync could not run', () => {
    expect(pullNotice({ state: 'idle', error: null })).toBeNull()
    expect(pullNotice({ state: 'offline', error: null })).toBe('Offline')
    expect(pullNotice({ state: 'unauthenticated', error: null })).toBe('Signed out')
    expect(pullNotice({ state: 'locked', error: null })).toBe('Locked')
    expect(pullNotice({ state: 'error', error: 'The server answered 500.' })).toBe('The server answered 500.')
  })

  it('shows the mark in place under reduced motion', async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    const p = await mount()
    pull(p.row, [140], false)
    const placed = p.mark.style.transform
    window.dispatchEvent(touchEvent('touchmove', [{ x: 180, y: 260 }]))
    expect(p.mark.style.transform).toBe(placed)
    expect(placed).not.toBe('translateY(0px)')
    window.dispatchEvent(touchEvent('touchcancel', []))
    expect(p.mark.style.transform).toBe('translateY(0px)')
  })

  it('tells a shell with its own pull to refresh that the page handles the pull', async () => {
    const pullHandled = vi.fn()
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.6.0', capabilities: ['pull-refresh'], pullHandled }
    await mount()
    expect(pullHandled).toHaveBeenCalledTimes(1)
    // A page restored from the page cache did not load again, and says it again.
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }))
    expect(pullHandled).toHaveBeenCalledTimes(1)
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    expect(pullHandled).toHaveBeenCalledTimes(2)
  })
})
