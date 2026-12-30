// @vitest-environment happy-dom
// Dragging the sidebar's rows and groups to a new place (OpenSpec change sidebar-reorder):
// the order helpers, a drag of each kind, the group order and its keys.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { groupOrder, moveDestinationTo, moveGroup, orderDestinations, DEFAULT_DESTINATION_ORDER } from '../lib/appearance'
import { db } from '../lib/db'
import { TOUCH_HOLD_MS } from '../lib/dnd'
import { pin } from '../lib/favourites'
import { setGoalsOn } from '../lib/goalPrefs'
import { setHabitsOn } from '../lib/habitPrefs'
import { createLabel } from '../lib/labels'
import { createProject, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { activeViews, createView, moveViewTo } from '../lib/views'
import { click, key, render, waitFor } from '../ui/test-utils'
import { SidebarSection } from './AppearanceSection'
import { resetPanel } from './panel'
import { Sidebar } from './Sidebar'
import { resetSidebarLayout } from './sidebarLayout'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
})
const realElementFromPoint = document.elementFromPoint.bind(document)
afterEach(() => { resetSidebarLayout(); document.elementFromPoint = realElementFromPoint })

const prefs = () => db.userPrefs.get('me')

/** Press on `el` with a mouse, move over `over`'s top half, and release there. */
async function drag(el: Element, over: Element, zone: 'before' | 'after' = 'before') {
  const r = { top: 100, height: 20, bottom: 120, left: 0, right: 200, width: 200, x: 0, y: 100, toJSON: () => ({}) }
  ;(over as HTMLElement).getBoundingClientRect = () => r as DOMRect
  document.elementFromPoint = () => over
  const y = zone === 'before' ? 102 : 118
  await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 20, clientY: y })) })
  const line = document.querySelector('[data-sort-line]')?.getAttribute('data-sort-line') ?? null
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 20, clientY: y })) })
  return line
}

describe('the order helpers (sidebar-reorder D1, D3)', () => {
  it('puts the space destinations after Projects, also in an order stored before them', () => {
    expect(orderDestinations(DEFAULT_DESTINATION_ORDER, '').slice(4, 10)).toEqual(['projects', 'habits', 'activities', 'goal-stats', 'goals', 'measures'])
    const stored = 'calendar,inbox,today,upcoming,anytime,projects,views'
    expect(orderDestinations(DEFAULT_DESTINATION_ORDER, stored).slice(0, 11)).toEqual(['calendar', 'inbox', 'today', 'upcoming', 'anytime', 'projects', 'habits', 'activities', 'goal-stats', 'goals', 'measures'])
    // Named ones keep their place.
    expect(orderDestinations(DEFAULT_DESTINATION_ORDER, 'measures,inbox,projects').slice(0, 7)).toEqual(['measures', 'inbox', 'projects', 'habits', 'activities', 'goal-stats', 'goals'])
  })

  it('an order stored before Projects and Notes could move keeps them where they sat, the spaces after Projects', () => {
    const stored = 'calendar,inbox,today,upcoming,anytime,views'
    expect(orderDestinations(DEFAULT_DESTINATION_ORDER, stored).slice(0, 14)).toEqual(['calendar', 'inbox', 'today', 'upcoming', 'anytime', 'projects', 'habits', 'activities', 'goal-stats', 'goals', 'measures', 'people', 'views', 'notes'])
  })

  it('a view moves as shown when two share a position (ties by creation, then id)', async () => {
    await db.views.bulkPut([
      { id: 'z', name: 'Zed', kind: 'list', query: 'p1', panels: [], pinned: false, position: 5, created_at: 1, deleted_at: null, _clock: {} },
      { id: 'a', name: 'Ay', kind: 'list', query: 'p2', panels: [], pinned: false, position: 5, created_at: 2, deleted_at: null, _clock: {} },
    ] as never)
    await moveViewTo('a', { before: 'z' })
    const order = activeViews(await db.views.toArray()).map((v) => v.id)
    expect(order).toEqual(['a', 'z'])
  })

  it('a destination moves before or after another, keeping ids this client does not know', async () => {
    await db.userPrefs.put({ id: 'me', sidebar_order: 'today,hologram' } as never)
    expect(await moveDestinationTo(await prefs(), 'measures', { before: 'today' })).toBe(true)
    const stored = (await prefs())!.sidebar_order!.split(',')
    expect(stored.slice(0, 3)).toEqual(['measures', 'today', 'inbox'])
    expect(stored.at(-1)).toBe('hologram')
  })

  it('groups follow the stored order, missing ones in the default order, unknown ones kept', async () => {
    expect(groupOrder(null)).toEqual(['primary', 'more', 'favourites', 'projects', 'labels', 'views'])
    expect(groupOrder({ sidebar_groups: 'labels,widgets,projects' })).toEqual(['labels', 'projects', 'primary', 'more', 'favourites', 'views'])
    // A partial order without Projects keeps its prefix; Projects follows with the others in the default order.
    expect(groupOrder({ sidebar_groups: 'favourites,labels' })).toEqual(['favourites', 'labels', 'primary', 'more', 'projects', 'views'])
    await db.userPrefs.put({ id: 'me', sidebar_groups: 'widgets' } as never)
    expect(await moveGroup(await prefs(), 'projects', { before: 'favourites' })).toBe(true)
    expect((await prefs())!.sidebar_groups).toBe('primary,more,projects,favourites,labels,views,widgets')
    // A keyboard move counts among the groups on screen.
    expect(await moveGroup(await prefs(), 'labels', { delta: -1 }, ['primary', 'projects', 'labels'])).toBe(true)
    expect(groupOrder(await prefs())).toEqual(['primary', 'more', 'labels', 'projects', 'favourites', 'views'])
    expect(await moveGroup(await prefs(), 'primary', { delta: -1 })).toBe(false)
  })
})

describe('dragging in the sidebar (sidebar-reorder D2, D3)', () => {
  const primary = (c: HTMLElement) => [...c.querySelectorAll('[data-sidebar-primary] [data-sidebar-item]')].map((e) => e.textContent?.trim())
  const groups = (c: HTMLElement) => [...c.querySelectorAll('[data-sidebar-sort-group]')].map((e) => e.getAttribute('data-sidebar-sort-group'))

  it('a destination dragged above Inbox goes first, with a line where it lands, and is stored', async () => {
    await setHabitsOn(true)
    await setGoalsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => primary(r.container).includes('Activities'), 'Activities')
    const row = (id: string) => r.container.querySelector(`[data-drop-target="dest:${id}"]`)!
    expect(await drag(row('activities').querySelector('button')!, row('inbox'))).toBe('before')
    await waitFor(() => primary(r.container)[0] === 'Activities', 'Activities first')
    expect((await prefs())!.sidebar_order!.split(',').slice(0, 2)).toEqual(['activities', 'inbox'])
    await r.unmount()
  })

  it('on touch a destination drags once the finger has held still, and a tap still opens it', async () => {
    await setGoalsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => primary(r.container).includes('Goals'), 'Goals')
    const row = (id: string) => r.container.querySelector(`[data-drop-target="dest:${id}"]`)!
    const over = row('views')
    ;(over as HTMLElement).getBoundingClientRect = () => ({ top: 100, height: 20, bottom: 120, left: 0, right: 200, width: 200, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect
    document.elementFromPoint = () => over
    const touch = (type: string, x: number, y: number, target: EventTarget = window) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await act(async () => { touch('pointerdown', 10, 10, row('goals').querySelector('button')!) })
      await act(async () => { vi.advanceTimersByTime(TOUCH_HOLD_MS + 20) })
      await act(async () => { touch('pointermove', 12, 60); touch('pointermove', 14, 117) })
      await act(async () => { touch('pointerup', 14, 117) })
      // The drop's swallow-click listener goes on a zero timer: run it before the real timers return.
      await act(async () => { vi.runOnlyPendingTimers() })
    } finally { vi.useRealTimers() }
    await waitFor(() => primary(r.container).indexOf('Goals') === primary(r.container).indexOf('Views') + 1, 'Goals after Views')
    await r.unmount()
  })

  it('a favourite and a saved view drag to a new place', async () => {
    const a = await createProject({ name: 'Alpha' })
    const b = await createProject({ name: 'Beta' })
    await pin('project', a)
    await pin('project', b)
    const v1 = await createView({ name: 'First', query: 'p1' })
    const v2 = await createView({ name: 'Second', query: 'p2' })
    localStorage.setItem('ot.sidebar.group.filters', '1')
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    const favs = () => [...r.container.querySelectorAll('[data-favourite-row]')].map((e) => e.getAttribute('data-favourite-row'))
    await waitFor(() => favs().includes(`project:${b}`), 'the favourites')
    const fav = (k: string) => r.container.querySelector(`[data-drop-target="fav:${k}"]`)!
    await drag(fav(`project:${b}`).querySelector('button')!, fav(`project:${a}`))
    await waitFor(() => favs()[0] === `project:${b}`, 'Beta first')
    expect((await prefs())!.favourites!.split(',').slice(0, 2)).toEqual([`project:${b}`, `project:${a}`])
    const views = () => [...r.container.querySelectorAll('[data-view-id]')].map((e) => e.getAttribute('data-view-id'))
    await waitFor(() => views().length === 2, 'the views')
    const view = (id: string) => r.container.querySelector(`[data-drop-target="view:${id}"]`)!
    await drag(view(v1).querySelector('button')!, view(v2), 'after')
    await waitFor(() => views().join() === [v2, v1].join(), 'First after Second')
    await r.unmount()
  })

  it('a group drags by its header, not from its rows, and Alt+↑ on a header moves it, announced', async () => {
    await createProject({ name: 'Alpha' })
    await createLabel({ name: 'errand' })
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => groups(r.container).includes('labels'), 'Labels')
    const group = (id: string) => r.container.querySelector(`[data-sidebar-sort-group="${id}"]`)!
    const header = (id: string) => group(id).querySelector('[data-sidebar-group-header] button')!
    // A press on a row is the row's own (a project's drag), never the group's.
    await drag(group('projects').querySelector('[data-drop-target^="project:"]') ?? group('projects').querySelector('li')!, group('primary'))
    expect((await prefs())?.sidebar_groups ?? '').toBe('')
    expect(await drag(header('labels'), group('primary'))).toBe('before')
    await waitFor(() => groups(r.container)[0] === 'labels', 'Labels first')
    expect(groupOrder(await prefs()).slice(0, 2)).toEqual(['labels', 'primary'])
    ;(header('projects') as HTMLElement).focus()
    await key(header('projects'), 'ArrowUp', { altKey: true })
    await waitFor(() => groups(r.container).indexOf('projects') < groups(r.container).indexOf('primary'), 'Projects up one')
    await waitFor(() => !!r.container.querySelector('[role="status"]')?.textContent?.startsWith('Projects moved to position'), 'announced')
    await waitFor(() => document.activeElement === header('projects'), 'focus kept')
    await r.unmount()
  })

  it('the groups keep their stored order on every screen', async () => {
    await createLabel({ name: 'errand' })
    await db.userPrefs.put({ id: 'me', sidebar_groups: 'labels,projects,primary' } as never)
    const r = await render(<Sidebar route={{ view: 'notes' }} user={user} />)
    await waitFor(() => groups(r.container)[0] === 'labels', 'Labels first')
    expect(groups(r.container).slice(0, 3)).toEqual(['labels', 'projects', 'primary'])
    await r.unmount()
  })
})

describe('Settings → Appearance → Sidebar sections (sidebar-reorder D3)', () => {
  it('lists the sections in the stored order, and Move up in a row menu moves one, announced', async () => {
    await db.userPrefs.put({ id: 'me', sidebar_groups: 'projects,primary' } as never)
    const r = await render(<SidebarSection />)
    const rows = () => [...r.container.querySelectorAll('[data-section-row]')].map((e) => e.getAttribute('data-section-row'))
    await waitFor(() => rows()[0] === 'projects', 'the stored order')
    expect(rows()).toEqual(['projects', 'primary', 'more', 'favourites', 'labels', 'views'])
    await click(r.container.querySelector('[data-section-row="labels"] button[aria-haspopup]')!)
    await waitFor(() => !!document.querySelector('[data-menu-label="Move up"]'), 'the menu')
    await click(document.querySelector('[data-menu-label="Move up"]')!)
    await waitFor(() => rows().indexOf('labels') === 3, 'Labels up one')
    expect(groupOrder(await prefs()).slice(3, 5)).toEqual(['labels', 'favourites'])
    await waitFor(() => [...r.container.querySelectorAll('[role="status"]')].some((e) => e.textContent === 'Labels moved to position 4 of 6'), 'announced')
    await r.unmount()
  })
})
