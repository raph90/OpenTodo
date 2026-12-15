// @vitest-environment happy-dom
// Today's habits as a deck on a narrow list (OpenSpec change today-habit-deck, tasks 2.1 to 2.3).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { occurrenceId } from '../../lib/ids'
import { resetModuleState } from '../../lib/moduleState'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import { deckCount, deckOrder } from './HabitDeck'

const cw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
const originalMedia = window.matchMedia
beforeEach(async () => {
  window.matchMedia = ((media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  resetModuleState()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  // A 360 px phone list: the strip measures its width (today-habit-deck D1).
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 360 } })
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  if (cw) Object.defineProperty(HTMLElement.prototype, 'clientWidth', cw)
  resetPanel()
})

async function habit(title: string, part: 'morning' | 'afternoon' | null = null): Promise<string> {
  const id = await createTask({ title, due: { date: '2026-11-11' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, day_part: part })
  return id
}
const top = () => document.querySelector<HTMLElement>('[data-deck-top]')?.dataset.deckTop
const count = () => document.querySelector('[data-deck-count]')?.textContent
function swipe(el: HTMLElement, dx: number, dy = 0) {
  const at = (type: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 }))
  act(() => { at('pointerdown', 200, 100) })
  act(() => { at('pointermove', 200 + dx / 2, 100 + dy / 2) })
  act(() => { at('pointermove', 200 + dx, 100 + dy) })
  act(() => { at('pointerup', 200 + dx, 100 + dy) })
}

describe('the deck order (2.1)', () => {
  it('due first, then settled; swiped ones go to the back in turn', () => {
    const cards = [{ id: 'a', settled: false, title: 'A' }, { id: 'b', settled: true, title: 'B' }, { id: 'c', settled: false, title: 'C' }]
    expect(deckOrder(cards, []).map((c) => c.id)).toEqual(['a', 'c', 'b'])
    expect(deckOrder(cards, ['a']).map((c) => c.id)).toEqual(['c', 'a', 'b'])
    expect(deckOrder(cards, ['a', 'c']).map((c) => c.id)).toEqual(['a', 'c', 'b'])
    expect(deckCount(cards)).toBe('2 left')
    expect(deckCount(cards.map((c) => ({ ...c, settled: true })))).toBe('All done')
  })
})

describe('the deck on Today (2.1 to 2.3)', () => {
  it('shows the top card and a count; a sideways swipe sends it back without writing; a short or upward one does not', async () => {
    const stretch = await habit('Stretch', 'morning')
    const read = await habit('Read', 'afternoon')
    const water = await habit('Water')
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => top() === stretch, 'the deck')
    expect(count()).toBe('3 left')
    expect(document.querySelectorAll('[data-deck-behind]').length).toBe(2)
    const writes = await db.outbox.count()
    swipe(document.querySelector<HTMLElement>('[data-deck-top]')!, -20)
    expect(top()).toBe(stretch)
    swipe(document.querySelector<HTMLElement>('[data-deck-top]')!, 0, -200)
    expect(top()).toBe(stretch)
    swipe(document.querySelector<HTMLElement>('[data-deck-top]')!, -200)
    await waitFor(() => top() === read, 'Read on top')
    expect(count()).toBe('3 left')
    expect(await db.outbox.count()).toBe(writes)
    expect(water).toBeTruthy()
    await r.unmount()
  })

  it('the ring checks in with Undo and the kept card goes behind the due ones; the title opens the habit', async () => {
    const read = await habit('Read', 'morning')
    const walk = await habit('Walk', 'afternoon')
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => top() === read, 'the deck')
    await click(document.querySelector<HTMLElement>('[data-deck-top] [data-strip-check]')!)
    await waitFor(async () => !!(await db.tasks.get(occurrenceId(read, '2026-11-11')))?.completed_at, 'checked in')
    await waitFor(() => top() === walk && count() === '1 left', 'Read behind Walk')
    expect(document.querySelector(`[data-deck-behind="${read}"]`)).not.toBeNull()
    await click(document.querySelector<HTMLElement>('[data-deck-top] [data-strip-open]')!)
    expect(location.pathname).toBe(`/habits/${walk}`)
    await r.unmount()
  })

  it('all done; Next and the arrow keys change cards for those not swiping, and say the name and the count', async () => {
    const read = await habit('Read', 'morning')
    const walk = await habit('Walk', 'afternoon')
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => top() === read, 'the deck')
    await click(document.querySelector<HTMLElement>('[data-deck-next]')!)
    await waitFor(() => top() === walk, 'Walk on top')
    expect(document.querySelector('[data-deck-said]')!.textContent).toBe('Walk, 2 left')
    const deck = document.querySelector<HTMLElement>('[data-habit-deck]')!
    act(() => { deck.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })) })
    await waitFor(() => top() === read, 'Read back on top')
    await act(async () => { await completeTask(read, { today: '2026-11-11' }); await completeTask(walk, { today: '2026-11-11' }) })
    await waitFor(() => count() === 'All done', 'all done')
    await r.unmount()
  })
})
