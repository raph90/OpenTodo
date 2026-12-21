// @vitest-environment happy-dom
// Placing a habit from its Today card (OpenSpec change today-habit-deck, tasks 3.1, 3.3, 3.4):
// a lift dropped on Today's list asks "When?" at the part's first hour, Done places the next
// unplaced time with Undo and Every day at…; a drop off the list, a viewer's card, nothing.
import { touchHabit } from '../../lib/habitTouched'
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { dayInstances } from '../../lib/habitInstances'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import type { User } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { hideBulkToast } from '../bulk/toastStore'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'
import { groupAt, startOfGroup } from './HabitPlace'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const TODAY = '2026-11-11'
const original = document.elementFromPoint
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  hideBulkToast()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.elementFromPoint = original
  resetPanel()
})

async function habit(title: string, extra: Record<string, unknown> = {}, time?: string): Promise<string> {
  const id = await createTask({ title, due: { date: TODAY, ...(time ? { time } : {}) }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const card = (id: string) => document.querySelector<HTMLElement>(`[data-strip-chip="${id}"]`)
const toast = () => document.querySelector('[data-bulk-toast]')
const shell = async () => { navigate({ view: 'today' }); return render(<Shell user={user} onLogout={() => {}} />) }

/** A mouse press on `el`, a move and a release over `over`. */
async function drag(el: Element, over: Element) {
  document.elementFromPoint = () => over
  await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 220 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 220 })) })
}

describe('where a drop lands (3.3)', () => {
  it('a part\'s first hour, and no group off Today\'s list', () => {
    expect([startOfGroup('morning'), startOfGroup('afternoon'), startOfGroup('evening'), startOfGroup('today')]).toEqual(['09:00', '13:00', '18:00', '09:00'])
    const list = document.createElement('section')
    list.dataset.group = 'afternoon'
    const row = list.appendChild(document.createElement('div'))
    const strip = list.appendChild(document.createElement('section'))
    strip.setAttribute('data-today-habits', '')
    const inStrip = strip.appendChild(document.createElement('div'))
    expect(groupAt(0, 0, { elementFromPoint: () => row } as unknown as Document)).toBe('afternoon')
    expect(groupAt(0, 0, { elementFromPoint: () => inStrip } as unknown as Document)).toBeNull()
    // A Today with no groups (only untimed habits): its empty list takes the card at 09:00.
    const main = document.createElement('main')
    const empty = main.appendChild(document.createElement('div'))
    expect(groupAt(0, 0, { elementFromPoint: () => empty, querySelector: () => null } as unknown as Document)).toBe('today')
    expect(groupAt(0, 0, { elementFromPoint: () => document.createElement('aside'), querySelector: () => null } as unknown as Document)).toBeNull()
  })
})

describe('placing from a card (3.1, 3.3, 3.4)', () => {
  it('a three-time habit dropped on Today asks When?, Done moves its 08:00 to 09:00, and Every day at makes it its own', async () => {
    const vitamins = await habit('Vitamins', { habit_times: ['08:00', '13:00', '20:00'] }, '08:00')
    const errand = await createTask({ title: 'Post the letter', due: { date: TODAY } })
    const r = await shell()
    await waitFor(() => !!card(vitamins) && !!document.querySelector(`[data-task-id="${errand}"]`), 'the card and the list')
    expect(card(vitamins)!.dataset.toPlace).toBe('3')
    await drag(card(vitamins)!, document.querySelector(`[data-task-id="${errand}"]`)!)
    await waitFor(() => !!document.querySelector('[data-testid="habit-place-when"]'), 'When?')
    await click(document.querySelector<HTMLElement>('[data-place-done]')!)
    await waitFor(async () => dayInstances(vitamins, TODAY, ['08:00', '13:00', '20:00'], await db.habitInstances.toArray())[0]?.at === '09:00', 'placed')
    await waitFor(() => card(vitamins)?.dataset.toPlace === '2', 'two to place')
    await waitFor(() => !!toast()?.textContent?.includes('Vitamins 08:00 moved to 09:00'), 'the toast')
    const every = [...toast()!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Every day at 09:00')!
    await click(every)
    await waitFor(async () => (await db.tasks.get(vitamins))?.habit_times?.join() === '09:00,13:00,20:00', 'every day')
    // Its own Undo, which puts the times back.
    await waitFor(() => !!toast()?.textContent?.includes('Vitamins every day at 09:00'), 'the Every day toast')
    await click([...toast()!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Undo')!)
    await waitFor(async () => (await db.tasks.get(vitamins))?.habit_times?.join() === '08:00,13:00,20:00', 'undone')
    await r.unmount()
  })

  it('a right-click asks When? without a drag (the single-pointer alternative)', async () => {
    const read = await habit('Read', {}, '08:00')
    const r = await shell()
    await waitFor(() => card(read)?.dataset.toPlace === '1', 'the card')
    await act(async () => { card(read)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!document.querySelector('[data-testid="habit-place-when"]'), 'When?')
    await r.unmount()
  })

  it('a drop back on the strip asks nothing', async () => {
    const read = await habit('Read', {}, '08:00')
    const r = await shell()
    await waitFor(() => !!card(read), 'the card')
    await drag(card(read)!, card(read)!)
    expect(document.querySelector('[data-testid="habit-place-when"]')).toBeNull()
    await r.unmount()
  })

  it('a kept habit\'s card does not lift (the viewer\'s is covered in habitPlace.test.ts)', async () => {
    const { completeTask } = await import('../../lib/ops')
    const read = await habit('Read', {}, '08:00')
    const r = await shell()
    await waitFor(() => card(read)?.dataset.toPlace === '1', 'the card')
    touchHabit(read)
    await act(async () => { await completeTask(read, { today: TODAY }) })
    await waitFor(() => !!card(read) && card(read)!.dataset.toPlace === undefined, 'kept, nothing to place')
    await r.unmount()
  })
})
