// @vitest-environment happy-dom
// A slot opened whole (fork: slot-dialog): double-click or Open slot, its note, its tasks in
// order with the chosen one beside, Alt+arrows to reorder, and ticked tasks to the bulk menu.
import Dexie from 'dexie'
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createTask, resetDeviceId } from '../../lib/ops'
import { createSlot } from '../../lib/slots'
import { click, flush, key, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { CalendarView } from '../CalendarView'
import { moveBefore } from '../../lib/slots'
import { resetPanel } from '../panel'
import { currentRoute, navigate } from '../router'

const DAY = '2026-10-14'
const original = window.matchMedia

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  window.matchMedia = ((q: string) => ({ matches: minWidthPx(q) <= 1280, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
  navigate({ view: 'day', date: DAY }, { replace: true })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = original
  resetPanel()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const qa = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)]
const order = () => qa('[data-slot-dialog-row]').map((r) => r.dataset.slotDialogRow)

async function slot() {
  const ids: string[] = []
  for (const title of ['File receipts', 'Pay rent', 'Reply to Sam']) ids.push(await createTask({ title, due: { date: DAY }, estimate_minutes: 5 }))
  const { id } = await createSlot({ date: DAY, start: '16:00', minutes: 60, title: 'Admin' })
  await db.slots.update(id, { task_ids: ids })
  return { id, ids }
}

describe('a slot opened whole', () => {
  it('double-click opens it: the first task beside, a note kept, Alt+arrows reorder', async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    expect(order()).toEqual(ids)
    await waitFor(() => !!q('[data-slot-dialog-task] [data-task-title], [data-slot-dialog-task] textarea'), 'the first task beside')
    // The note.
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
      set.call(note, 'Bank closes at 5')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { note.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    await waitFor(async () => (await db.slots.get(id))?.note === 'Bank closes at 5', 'the note saved')
    // Alt+↓ moves the first task below the second.
    await key(qa('[data-slot-dialog-open]')[0], 'ArrowDown', { altKey: true })
    await waitFor(async () => (await db.slots.get(id))?.task_ids.join() === [ids[1], ids[0], ids[2]].join(), 'reordered')
    await waitFor(() => order().join() === [ids[1], ids[0], ids[2]].join(), 'the list follows')
    // A task chosen shows beside.
    await click(qa('[data-slot-dialog-open]')[2])
    await waitFor(() => qa('[data-slot-dialog-open]')[2].getAttribute('aria-current') === 'true', 'chosen')
    await r.unmount()
  })

  it('ticked tasks offer the bulk menu', async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    expect(q('[data-slot-bulk]')).toBeNull()
    await click(q(`[data-slot-dialog-row="${ids[0]}"] [data-slot-dialog-tick]`)!)
    await click(q(`[data-slot-dialog-row="${ids[2]}"] [data-slot-dialog-tick]`)!)
    await waitFor(() => q('[data-slot-bulk]')?.textContent?.includes('Edit 2 tasks') ?? false, 'Edit 2 tasks')
    await r.unmount()
  })

  it('lists done and open tasks in the slot order; Move down from the handle, then Undo in the dialog', async () => {
    const { id, ids } = await slot()
    await db.tasks.update(ids[0], { completed_at: Date.now() })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    expect(order()).toEqual(ids)
    // A synced note shows while the field is untouched, and leaving it writes nothing back.
    await db.slots.update(id, { note: 'From the phone' })
    await waitFor(() => q<HTMLTextAreaElement>('[data-slot-note]')!.value === 'From the phone', 'the synced note')
    await click(q(`[data-slot-dialog-row="${ids[0]}"] [data-move-handle], [data-slot-dialog-row="${ids[0]}"] button[aria-label^="Move"]`)!)
    await waitFor(() => qa('[role="menuitem"]').some((m) => m.textContent?.includes('Move down')), 'Move down')
    await click(qa('[role="menuitem"]').find((m) => m.textContent?.includes('Move down'))!)
    await waitFor(async () => (await db.slots.get(id))?.task_ids.join() === [ids[1], ids[0], ids[2]].join(), 'moved down')
    await waitFor(() => !!q('[data-slot-dialog-undo]'), 'Undo in the dialog')
    await click(q('[data-slot-dialog-undo]')!)
    await waitFor(async () => (await db.slots.get(id))?.task_ids.join() === ids.join(), 'undone')
    expect((await db.slots.get(id))?.note).toBe('From the phone')
    await r.unmount()
  })

  it('a double-click inside the popover edits there and opens no dialog', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot-name="${id}"]`), 'the slot')
    await click(q(`[data-slot-name="${id}"]`)!)
    await waitFor(() => !!q('[data-slot-title]'), 'the popover')
    await act(async () => { q('[data-slot-title]')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    expect(q(`[data-slot-dialog="${id}"]`)).toBeNull()
    expect(q('[data-slot-title]')).not.toBeNull()
    await r.unmount()
  })

  it('keeps a saved note shown, mirrors any Undo offer raised while open, names Edit by its text, and lists the habits it holds', async () => {
    const { id, ids } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const gym = await createTask({ title: 'Stretch', due: { date: DAY, time: '16:30' }, estimate_minutes: 10, recurrence: 'every day' })
    await updateTask(gym, { habit: true })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    await waitFor(() => !!q('[data-slot-dialog-habit]'), 'the habit listed')
    // ⌘+Enter: the text stays while the write lands.
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { note.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true })) })
    expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    await waitFor(async () => (await db.slots.get(id))?.note === 'Bring the folder', 'saved')
    // An offer from the page (a bulk action's) shows inside the dialog.
    const { showUndoToast } = await import('../bulk/toastStore')
    await act(async () => { showUndoToast('Moved 2 tasks to the Trash', 'undo-1') })
    await waitFor(() => q('[data-slot-dialog-undo]')?.closest('div')?.textContent?.includes('Moved 2 tasks to the Trash') ?? false, 'the offer in the dialog')
    await click(q(`[data-slot-dialog-row="${ids[0]}"] [data-slot-dialog-tick]`)!)
    await waitFor(() => !!q('[data-slot-bulk] button'), 'Edit 1 task')
    expect(q('[data-slot-bulk] button')!.getAttribute('aria-label')).toBeNull()
    await r.unmount()
  })

  it('a note that fails to save stays in the field with the error, and closing leaves the dialog open', async () => {
    const { id } = await slot()
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
    expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    // Leaving the field for Discard changes does not retry the failed save.
    const calls = spy.mock.calls.length
    await act(async () => { q<HTMLTextAreaElement>('[data-slot-note]')!.focus(); q<HTMLElement>('[data-slot-note-discard]')!.focus() })
    expect(spy.mock.calls.length).toBe(calls)
    expect(q('[data-slot-note-discard]')).not.toBeNull()
    // Edited after the failure, moving to Discard changes still saves nothing.
    await act(async () => {
      const el = q<HTMLTextAreaElement>('[data-slot-note]')!
      el.focus()
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, 'Bring the blue folder')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { q<HTMLElement>('[data-slot-note-discard]')!.focus() })
    expect(spy.mock.calls.length).toBe(calls)
    // Discard changes closes without the note: the stored one stays as it was.
    await click(q('[data-slot-note-discard]')!)
    await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'the dialog closed')
    expect((await db.slots.get(id))!.note ?? '').toBe('')
    spy.mockRestore()
    await r.unmount()
  })

  it('while a close waits for its save the note takes no typing, and a failed save gives it back', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = () => q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note(), 'Bring the folder')
      note().dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    let fail = () => {}
    const spy = vi.spyOn(slots, 'saveSlotNote').mockImplementation(() => new Promise((_, rej) => { fail = () => rej(new Error('Storage is full.')) }))
    try {
      note().focus()
      await key(note(), 'Escape')
      await waitFor(() => note().readOnly, 'read-only while closing')
      fail()
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(note().readOnly).toBe(false)
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it("Expand on the task beside closes through the dialog: a failed note save keeps it, and the calendar", async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [aria-label="Task actions"]'), 'the task beside')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    try {
      await click(q('[data-slot-dialog-task] [aria-label="Task actions"]')!)
      const expand = () => qa('[role="menuitem"]').find((b) => b.textContent?.includes('Expand'))
      await waitFor(() => !!expand(), 'Expand')
      await click(expand()!)
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(currentRoute().view).toBe('day')
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('an instance put in a slot keeps its menu in the slot\'s dialog, with Take out, and the phone agenda lists it in the slot', async () => {
    const { id } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const { addInstanceToSlot } = await import('../../lib/slots')
    const h = await createTask({ title: 'Stretch', due: { date: DAY, time: '09:00' }, recurrence: 'every day' })
    await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
    expect((await addInstanceToSlot(id, h, '09:00')).error).toBeUndefined()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    // Three tasks fill the slot's rows: the instance is listed in the slot's dialog.
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    const row = () => q('[data-slot-dialog-habit]')
    await waitFor(() => !!row(), 'the instance in the slot')
    await act(async () => { row()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true })) })
    await waitFor(() => !!q('[data-occurrence-action="slot-out"]'), 'Take out of the slot')
    await key(document.activeElement ?? document.body, 'Escape')
    await r.unmount()
    // The phone's week agenda.
    window.matchMedia = ((q: string) => ({ matches: minWidthPx(q) <= 390, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    navigate({ view: 'week', date: DAY }, { replace: true })
    const w = await render(<CalendarView mode="week" date={DAY} />)
    await waitFor(() => !!q(`[data-agenda-slot="${id}"] button`), 'the agenda slot')
    await click(q(`[data-agenda-slot="${id}"] button`)!)
    await waitFor(() => !!q(`[data-agenda-slot="${id}"] [data-agenda-slot-habit]`), 'the instance in the agenda slot')
    expect(q(`[data-agenda-slot="${id}"] button`)!.textContent).toContain('0 of 4')
    await w.unmount()
  })

  it('with repeating occurrences hidden the phone agenda counts the instances stored in a slot, as its dialog does', async () => {
    const { id } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const { addInstanceToSlot } = await import('../../lib/slots')
    const { setCalendarProjections } = await import('./projectionSwitches')
    const h = await createTask({ title: 'Stretch', due: { date: DAY, time: '09:00' }, recurrence: 'every day' })
    await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
    expect((await addInstanceToSlot(id, h, '09:00')).error).toBeUndefined()
    // Its occurrences not drawn: the instance is no habit row of the slot.
    setCalendarProjections(false)
    window.matchMedia = ((q: string) => ({ matches: minWidthPx(q) <= 390, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    navigate({ view: 'week', date: DAY }, { replace: true })
    const w = await render(<CalendarView mode="week" date={DAY} />)
    await waitFor(() => !!q(`[data-agenda-slot="${id}"] button`), 'the agenda slot')
    try { expect(q(`[data-agenda-slot="${id}"] button`)!.textContent).toContain('0 of 4') } finally { setCalendarProjections(true) }
    await w.unmount()
  })

  it("a habit's actions button opens its menu, and the menu's Open closes through the dialog: a failed note save keeps it", async () => {
    const { id } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const { addInstanceToSlot } = await import('../../lib/slots')
    const h = await createTask({ title: 'Stretch', due: { date: DAY, time: '09:00' }, recurrence: 'every day' })
    await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
    await addInstanceToSlot(id, h, '09:00')
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-habit] [data-slot-habit-actions]'), 'the actions button')
    expect(q('[data-slot-dialog-habit] [data-slot-habit-actions]')!.getAttribute('aria-label')).toBe('Actions for Stretch')
    // Escape gives focus back to the button that opened the menu.
    const button = q<HTMLButtonElement>('[data-slot-dialog-habit] [data-slot-habit-actions]')!
    button.focus()
    await click(button)
    await waitFor(() => !!q('[data-occurrence-action="open"]'), 'the menu')
    await key(document.activeElement ?? document, 'Escape')
    await waitFor(() => !q('[data-occurrence-action="open"]') && document.activeElement === q('[data-slot-dialog-habit] [data-slot-habit-actions]'), 'focus back on the button')
    // Shift+F10 on the focused button (the key bubbles to the row) gives focus back to the button too.
    button.focus()
    await key(button, 'F10', { shiftKey: true })
    await waitFor(() => !!q('[data-occurrence-action="open"]'), 'the menu from the keyboard')
    await key(document.activeElement ?? document, 'Escape')
    await waitFor(() => !q('[data-occurrence-action="open"]') && document.activeElement === q('[data-slot-dialog-habit] [data-slot-habit-actions]'), 'focus back on the button after Shift+F10')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    try {
      await click(q('[data-slot-dialog-habit] [data-slot-habit-actions]')!)
      await waitFor(() => !!q('[data-occurrence-action="open"]'), 'the menu')
      expect(q('[data-occurrence-action="slot-out"]')).not.toBeNull()
      await click(q('[data-occurrence-action="open"]')!)
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
      expect(currentRoute().view).toBe('day')
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('Start focus on the task beside closes through the dialog: a failed note save keeps it', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-panel-focus]'), 'Start focus')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    try {
      await click(q('[data-slot-dialog-task] [data-panel-focus]')!)
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
      expect(currentRoute().view).toBe('day')
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('leaving while a submitted note is still saving waits for it: a failure keeps the dialog and gives the text back', async () => {
    const { id } = await slot()
    navigate({ view: 'day', date: DAY }, { replace: true })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    note.focus()
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    let fail = () => {}
    const held = new Promise<never>((_, rej) => { fail = () => rej(new Error('Storage is full.')) })
    const spy = vi.spyOn(slots, 'saveSlotNote').mockImplementation(() => held)
    try {
      await act(async () => { note.blur() })
      await act(async () => { navigate({ view: 'inbox' }) })
      expect(currentRoute().view).toBe('day')
      await act(async () => { fail() })
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(currentRoute().view).toBe('day')
      expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('Show connections keeps the latest close: a note save that failed after it opened is tried again before leaving', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-panel-focus]'), 'the task beside')
    const signals = await import('../signals')
    const realConnected = signals.useConnected
    const connected = vi.spyOn(signals, 'useConnected').mockImplementation((...a) => { realConnected(...a); return true as never })
    const opened = vi.spyOn(signals, 'openConnections').mockImplementation(() => {})
    const slots = await import('../../lib/slots')
    let fail = () => {}
    const held = new Promise<never>((_, rej) => { fail = () => rej(new Error('Storage is full.')) })
    const spy = vi.spyOn(slots, 'saveSlotNote').mockImplementationOnce(() => held)
    try {
      const note = q<HTMLTextAreaElement>('[data-slot-note]')!
      note.focus()
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
        note.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => { note.blur() })
      await click(q('[data-slot-dialog-task] button[aria-label="Task actions"]')!)
      await waitFor(() => !!q('[data-show-connections]'), 'Show connections')
      await click(q('[data-show-connections]')!)
      await waitFor(() => opened.mock.calls.length === 1, 'Connections opened')
      const leave = opened.mock.calls[0][2]!
      await act(async () => { fail() })
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      const go = vi.fn()
      await act(async () => { leave(go) })
      await waitFor(() => go.mock.calls.length === 1, 'left')
      expect((await db.slots.get(id))!.note).toBe('Bring the folder')
    } finally { spy.mockRestore(); connected.mockRestore(); opened.mockRestore() }
    await r.unmount()
  })

  it("Shift+C in the slot's task (the Dialog stops keys before the window) focuses its composer, also from its Version history", async () => {
    await db.meta.put({ key: 'userId', value: 'u-me' })
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-panel-focus]'), 'the task beside')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    note.focus()
    await key(note, 'C', { shiftKey: true })
    expect(document.activeElement).toBe(note)
    const focusBtn = q<HTMLElement>('[data-slot-dialog-task] [data-panel-focus]')!
    focusBtn.focus()
    await key(focusBtn, 'C', { shiftKey: true })
    await waitFor(() => document.activeElement?.id === 'slot-comment-composer' && !!document.activeElement.closest('[data-slot-dialog-task]'), 'the composer focused')
    const { showTaskDialog } = await import('../task-detail/taskDialogs')
    await act(async () => { showTaskDialog(ids[0], 'history') })
    await waitFor(() => !!document.querySelector('[data-task-dialog="history"]'), 'Version history')
    const history = document.querySelector<HTMLElement>('[data-task-dialog="history"] button')!
    history.focus()
    await key(history, 'C', { shiftKey: true })
    await waitFor(() => !document.querySelector('[data-task-dialog="history"]') && document.activeElement?.id === 'slot-comment-composer', 'closed, the composer focused')
    await r.unmount()
  })

  it('while one close waits for the note save a second is dropped: only the first runs', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-panel-focus]'), 'the task beside')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const focus = await import('../focus/startFocus')
    const started = vi.spyOn(focus, 'startFocusOn').mockResolvedValue(undefined as never)
    let release = () => {}
    const held = new Promise<void>((res) => { release = res })
    const real = slots.saveSlotNote
    const spy = vi.spyOn(slots, 'saveSlotNote').mockImplementation(async (...a) => { await held; return real(...a) })
    try {
      await key(note, 'Escape')
      await click(q('[data-slot-dialog-task] [data-panel-focus]')!)
      await act(async () => { release() })
      await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'closed')
      expect(started).not.toHaveBeenCalled()
    } finally { spy.mockRestore(); started.mockRestore() }
    await r.unmount()
  })

  it("the bulk menu's Start focus closes through the dialog too: a failed note save keeps it", async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(q(`[data-slot-dialog-row="${ids[0]}"] [data-slot-dialog-tick]`)!)
    await waitFor(() => !!q('[data-slot-bulk] button'), 'Edit 1 task')
    const slots = await import('../../lib/slots')
    const focus = await import('../focus/startFocus')
    const started = vi.spyOn(focus, 'startFocusOn').mockResolvedValue(undefined as never)
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    const item = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((x) => x.textContent?.includes('Start focus'))
    try {
      await click(q('[data-slot-bulk] button')!)
      await waitFor(() => !!item(), 'Start focus in the menu')
      await click(item()!)
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
      expect(started).not.toHaveBeenCalled()
      // Saved, it leaves for the focus.
      spy.mockRestore()
      await click(q('[data-slot-bulk] button')!)
      await waitFor(() => !!item(), 'Start focus again')
      await click(item()!)
      await waitFor(() => started.mock.calls.length === 1 && !q(`[data-slot-dialog="${id}"]`), 'focus started, the dialog closed')
    } finally { spy.mockRestore(); started.mockRestore() }
    await r.unmount()
  })

  it("a Continues link in the task beside opens through the slot: a failed note save keeps the dialog and the panel as they were", async () => {
    const { splitFromOccurrence } = await import('../../lib/seriesSplitActions')
    const { panelTaskId, setTaskSplit } = await import('../panel')
    const series = await createTask({ title: 'Study', due: { date: '2026-10-12', time: '18:00' }, recurrence: 'every weekday' })
    const NEXT = '2026-10-15'
    const piece = (await splitFromOccurrence(series, NEXT, { due: { date: NEXT, time: '16:15' } }))!.id
    const done = setTaskSplit(true)
    const { id } = await createSlot({ date: NEXT, start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [piece] })
    const r = await render(<CalendarView mode="day" date={NEXT} />)
    try {
      await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
      await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
      await waitFor(() => !!q('[data-slot-dialog-task] [data-continues="from"]'), 'the link back')
      const note = q<HTMLTextAreaElement>('[data-slot-note]')!
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
        note.dispatchEvent(new Event('input', { bubbles: true }))
      })
      const before = panelTaskId()
      const slots = await import('../../lib/slots')
      const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
      try {
        await click(q('[data-slot-dialog-task] [data-continues="from"]')!)
        await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
        expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
        expect(panelTaskId()).toBe(before)
      } finally { spy.mockRestore() }
    } finally { done(); await r.unmount() }
  })

  it('the dialog keeps its slot and its unsaved note when the range moves past it, and closes once the slot is deleted', async () => {
    const { id, ids } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const { addInstanceToSlot, takeInstanceOutOfSlot } = await import('../../lib/slots')
    const { instanceId } = await import('../../lib/habitInstances')
    const h = await createTask({ title: 'Stretch', due: { date: DAY, time: '09:00' }, recurrence: 'every day' })
    await updateTask(h, { habit: true, habit_times: ['09:00', '18:00'] })
    await addInstanceToSlot(id, h, '09:00')
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await waitFor(() => !!q('[data-slot-dialog-habit]'), 'the habit on the grid')
    // The shown days no longer hold it (as when Week narrows to three days on a phone).
    await r.rerender(<CalendarView mode="day" date="2026-10-20" />)
    await waitFor(() => !q(`[data-slot="${id}"]`), 'the slot out of range')
    expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    // Its habit rows are live too: taken out of the slot, the habit leaves the dialog.
    await waitFor(() => !!q('[data-slot-dialog-habit]'), 'the habit off the grid')
    await act(async () => { await takeInstanceOutOfSlot(id, instanceId(h, DAY, '09:00')) })
    await waitFor(() => !q('[data-slot-dialog-habit]'), 'the habit gone')
    // Still live: a reorder synced meanwhile shows, and the draft stays.
    const before = order()
    await act(async () => { await db.slots.update(id, { task_ids: [...before].reverse() as string[] }) })
    await waitFor(() => order().join() === [...before].reverse().join(), 'the synced order')
    expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    // Moved by sync to another day outside the range, it is still the same slot: the dialog and the draft stay.
    // As another device's move writes it: the slot and its tasks to the new day.
    await act(async () => {
      await db.slots.update(id, { date: '2026-10-25' })
      for (const t of ids) await db.tasks.update(t, { due: { date: '2026-10-25' } })
    })
    await waitFor(() => q(`[data-slot-dialog="${id}"]`) !== null && order().length === 3 && !!q('[data-slot-dialog]')?.textContent?.includes('Pay rent'), 'kept on its new day')
    expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    await act(async () => { await db.slots.update(id, { deleted_at: Date.now() }) })
    await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'closed once deleted')
    await r.unmount()
  })

  it('leaving the page with an unsaved note saves it first; a failed save keeps the dialog and the draft', async () => {
    const { id } = await slot()
    navigate({ view: 'day', date: DAY }, { replace: true })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    note.focus()
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    try {
      await act(async () => { navigate({ view: 'inbox' }) })
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(currentRoute().view).toBe('day')
      expect(q<HTMLTextAreaElement>('[data-slot-note]')!.value).toBe('Bring the folder')
    } finally { spy.mockRestore() }
    await act(async () => { navigate({ view: 'inbox' }) })
    await waitFor(() => currentRoute().view === 'inbox', 'left once saved')
    expect((await db.slots.get(id))!.note).toBe('Bring the folder')
    await r.unmount()
  })

  it('two quick Alt+Down presses move a task down two places', async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const first = qa('[data-slot-dialog-open]')[0]
    await act(async () => {
      for (let i = 0; i < 2; i++) first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }))
    })
    await waitFor(async () => (await db.slots.get(id))?.task_ids.join() === [ids[1], ids[2], ids[0]].join(), 'moved twice')
    await r.unmount()
  })

  it('a row moved with Alt+Down keeps its title focused when the move drops focus to the page, so the next press acts on it', async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const first = qa('[data-slot-dialog-open]')[0]
    first.focus()
    await act(async () => {
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }))
      first.blur() // a browser blurs the focused element when its row is moved in the DOM
    })
    await waitFor(() => order().join() === [ids[1], ids[0], ids[2]].join(), 'moved')
    await waitFor(() => document.activeElement === q(`[data-slot-dialog-row="${ids[0]}"] [data-slot-dialog-open]`), 'its title focused again')
    await r.unmount()
  })

  it("a link in the slot's task opens through the slot: one of its tasks is selected, anything else waits for the note to save", async () => {
    const { id, ids } = await slot()
    navigate({ view: 'day', date: DAY }, { replace: true })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const { openRef } = await import('../RefChip')
    await act(async () => { openRef('task', ids[1]) })
    await waitFor(() => q(`[data-slot-dialog-row="${ids[1]}"] [data-slot-dialog-open]`)?.getAttribute('aria-current') === 'true', 'selected in the slot')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    try {
      await act(async () => { openRef('note', 'n1') })
      await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
      expect(currentRoute().view).toBe('day')
      expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    } finally { spy.mockRestore() }
    await act(async () => { openRef('note', 'n1') })
    await waitFor(() => currentRoute().view === 'notes' && !q(`[data-slot-dialog="${id}"]`), 'opened once saved')
    expect((await db.slots.get(id))!.note).toBe('Bring the folder')
    await r.unmount()
  })

  it('a newer synced note replaces the saved copy shown', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-note]'), 'the note')
    const slots = await import('../../lib/slots')
    const real = slots.saveSlotNote
    // The save lands, and a synced edit arrives before the live note ever shows the saved text.
    const spy = vi.spyOn(slots, 'saveSlotNote').mockImplementation(async (sid, text) => {
      const res = await real(sid, text)
      await db.slots.update(sid, { note: 'From the phone', _clock: { ...(await db.slots.get(sid))!._clock, note: { ts: (res.clock ?? 0) + 1, device: 'phone' } } } as never)
      return res
    })
    try {
      const note = q<HTMLTextAreaElement>('[data-slot-note]')!
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
        note.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => { note.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
      await waitFor(() => q<HTMLTextAreaElement>('[data-slot-note]')!.value === 'From the phone', 'the synced note')
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('This occurrence on a repeating task beside saves the note, closes the slot and opens the occurrence in the panel', async () => {
    const t1 = await createTask({ title: 'Water the plants', due: { date: DAY }, recurrence: 'every week', estimate_minutes: 5 })
    const { id } = await createSlot({ date: DAY, start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [t1] })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-scope-control]'), 'the scope control')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const thisOne = qa('[data-slot-dialog-task] [data-scope-control] button, [data-slot-dialog-task] [data-scope-control] [role="radio"]').find((b) => b.textContent?.includes('This occurrence'))!
    await click(thisOne)
    await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'the slot closed')
    expect((await db.slots.get(id))!.note).toBe('Bring the folder')
    // Opened as the calendar opens a task here (its page, or the panel where one docks), on that occurrence.
    const { panelTaskId } = await import('../panel')
    const route = currentRoute() as { view: string; id?: string }
    expect(panelTaskId() ?? (route.view === 'task' ? route.id : null)).toBe(t1)
    await r.unmount()
  })

  it("closing the slot keeps the panel's This and following on the same task", async () => {
    const t1 = await createTask({ title: 'Water the plants', due: { date: DAY }, recurrence: 'every week', estimate_minutes: 5 })
    const { id } = await createSlot({ date: DAY, start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [t1] })
    const { openTaskPanel } = await import('../panel')
    const { setFollowing, useFollowing } = await import('../task-detail/occurrenceView')
    const later = (await import('../../lib/dateParts')).addDaysISO(DAY, 7)
    openTaskPanel(t1, later)
    setFollowing({ id: t1, date: later })
    const task = (await db.tasks.get(t1))!
    const Probe = () => <span data-following>{useFollowing(task) ?? 'none'}</span>
    const r = await render(<><Probe /><CalendarView mode="day" date={DAY} /></>)
    await waitFor(() => q('[data-following]')?.textContent === later, 'the panel on This and following')
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-task] [data-scope-control]'), 'the task beside')
    await key(q('[data-slot-note]')!, 'Escape')
    await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'the slot closed')
    expect(q('[data-following]')!.textContent).toBe(later)
    setFollowing(null)
    await r.unmount()
  })

  it('the phone agenda opens a slot whole from its checklist, with its note', async () => {
    const { id } = await slot()
    await db.slots.update(id, { note: 'Bank closes at 5' })
    window.matchMedia = ((q: string) => ({ matches: minWidthPx(q) <= 390, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    navigate({ view: 'week', date: DAY }, { replace: true })
    const w = await render(<CalendarView mode="week" date={DAY} />)
    await waitFor(() => !!q(`[data-agenda-slot="${id}"] button`), 'the agenda slot')
    await click(q(`[data-agenda-slot="${id}"] button`)!)
    await waitFor(() => !!q(`[data-agenda-slot="${id}"] [data-agenda-slot-open]`), 'Open slot')
    await click(q(`[data-agenda-slot="${id}"] [data-agenda-slot-open]`)!)
    await waitFor(() => q<HTMLTextAreaElement>(`[data-slot-dialog="${id}"] [data-slot-note]`)?.value === 'Bank closes at 5', 'the dialog with its note')
    await w.unmount()
  })

  it("an edit made while the slot is open never takes the panel's This and following or Also past ones", async () => {
    const t1 = await createTask({ title: 'Water the plants', due: { date: DAY }, recurrence: 'every week', estimate_minutes: 5 })
    const { id } = await createSlot({ date: DAY, start: '16:00', minutes: 60, title: 'Admin' })
    await db.slots.update(id, { task_ids: [t1] })
    const ops = await import('../../lib/ops')
    const split = vi.fn(async () => t1)
    const stop = ops.redirectNextEdit(t1, split)
    const committed = vi.fn()
    ops.setPastScope({ id: t1, committed })
    try {
      const r = await render(<CalendarView mode="day" date={DAY} />)
      await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
      await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
      await waitFor(() => !!q('[data-slot-dialog-task] [data-scope-control]'), 'the task beside')
      // The undoable rename and repeat paths, and the note editor, read the scopes the same way.
      expect(ops.editRedirected(t1)).toBe(false)
      expect(ops.pastScopeActive(t1)).toBe(false)
      const past = await import('../../lib/seriesPastActions')
      const carry = vi.spyOn(past, 'carryNotePast').mockResolvedValue(undefined as never)
      await ops.saveNote('task', t1, { note: 'Mist them' })
      expect(carry).not.toHaveBeenCalled()
      await ops.updateTask(t1, { title: 'Water the ferns' })
      expect(split).not.toHaveBeenCalled()
      expect(committed).not.toHaveBeenCalled()
      expect((await db.tasks.get(t1))!.title).toBe('Water the ferns')
      await key(q('[data-slot-note]')!, 'Escape')
      await waitFor(() => !q(`[data-slot-dialog="${id}"]`), 'the slot closed')
      // Back in the panel, its choice applies again; a closing save from the slot's editor still keeps out of it.
      expect(ops.pastScopeActive(t1)).toBe(true)
      await ops.saveNote('task', t1, { note: 'Mist them daily' }, {}, true)
      expect(carry).not.toHaveBeenCalled()
      carry.mockRestore()
      await ops.updateTask(t1, { title: 'Water the palms' })
      expect(split).toHaveBeenCalled()
      await r.unmount()
    } finally { stop(); ops.setPastScope(null) }
  })

  it('a viewer of a shared habit due today gets no check-in from its slot row (grid and phone agenda)', async () => {
    const { slotHabitRow } = await import('./SlotHabitMenu')
    const task = { id: 'h1', title: 'Stretch', habit: true, completed_at: null, project_id: 'shared', series_id: null } as never
    const viewer = new Map([['shared', { projectId: 'shared', role: 'viewer', ownerId: 'them', members: [] }]]) as never
    const editor = new Map([['shared', { projectId: 'shared', role: 'editor', ownerId: 'them', members: [] }]]) as never
    expect(slotHabitRow({ kind: 'task', id: 'h1', task } as never, () => {}, DAY, viewer).check).toBeNull()
    expect(slotHabitRow({ kind: 'task', id: 'h1', task } as never, () => {}, DAY, editor).check).not.toBeNull()
  })

  it("an edit begun while the slot is open keeps out of the panel's scopes though the slot closes before it saves", async () => {
    const t1 = await createTask({ title: 'Water the plants', due: { date: DAY }, recurrence: 'every week' })
    const ops = await import('../../lib/ops')
    const { titleUndoable, recurrenceUndoable } = await import('../../lib/undoActions')
    const { applyTitleEdit } = await import('../titleEdit')
    const split = vi.fn(async () => t1)
    const stop = ops.redirectNextEdit(t1, split)
    const committed = vi.fn()
    ops.setPastScope({ id: t1, committed })
    try {
      for (const edit of [() => titleUndoable(t1, 'Water the ferns'), () => ops.updateTask(t1, { title: 'Water the palms' }), () => recurrenceUndoable(t1, 'every 2 weeks')]) {
        const release = ops.holdPanelEditScopes()
        const p = edit()
        release() // the slot closes while the edit is still on its way
        await p
        expect(split).not.toHaveBeenCalled()
        expect(committed).not.toHaveBeenCalled()
      }
      // A repeat rule typed in the title reaches setRecurrence after the title is written.
      const task = (await db.tasks.get(t1))!
      const release = ops.holdPanelEditScopes()
      const p = applyTitleEdit(task, { patch: { title: 'Water the palms', recurrence: 'every 3 weeks' }, labels: [], reminders: [], links: [] } as never, [])
      release()
      await p
      expect(split).not.toHaveBeenCalled()
      expect(committed).not.toHaveBeenCalled()
      expect((await db.tasks.get(t1))!.title).toBe('Water the palms')
    } finally { stop(); ops.setPastScope(null) }
  })

  it('counts the habits it lists, each once', async () => {
    const { id } = await slot()
    const { updateTask } = await import('../../lib/ops')
    const gym = await createTask({ title: 'Stretch', due: { date: DAY, time: '16:30' }, estimate_minutes: 10, recurrence: 'every day' })
    await updateTask(gym, { habit: true })
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => qa('[data-slot-dialog-habit]').length === 1, 'the habit listed')
    expect(q(`[data-slot-dialog="${id}"]`)!.textContent).toContain('0 of 4 done')
    await r.unmount()
  })

  it('Undo in the dialog says what it did and settles the page offer; a message without Undo shows too', async () => {
    const { id, ids } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    await act(async () => { q(`[data-slot-dialog-row="${ids[0]}"] [data-slot-dialog-open]`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })) })
    await waitFor(() => !!q('[data-slot-dialog-undo]'), 'Undo in the dialog')
    await click(q('[data-slot-dialog-undo]')!)
    await waitFor(async () => (await db.slots.get(id))?.task_ids.join() === ids.join(), 'undone')
    await waitFor(() => !q('[data-slot-dialog-undo]') && (q(`[data-slot-dialog="${id}"] [role="status"]`)?.textContent ?? '').startsWith('Undone'), 'the result in the dialog')
    const { bulkToast, showBulkToast } = await import('../bulk/toastStore')
    expect(bulkToast()?.undoId ?? null).toBeNull()
    expect(bulkToast()?.result ?? '').toMatch(/^Undone/)
    await act(async () => { showBulkToast("Couldn't move the task.", null) })
    await waitFor(() => q(`[data-slot-dialog="${id}"] [role="status"]`)?.textContent === "Couldn't move the task.", 'the message in the dialog')
    await r.unmount()
  })

  /** The note of a batch applyBatch is asked to write, if it writes one. */
  const noteOf = (changes: readonly { patch: object }[]) => (changes[0]?.patch as { note?: string } | undefined)?.note

  it('a note saved with ⌘+Enter and cleared before the first write lands ends cleared, and the old text never comes back', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = () => q<HTMLTextAreaElement>('[data-slot-note]')!
    const write = (v: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note(), v)
      note().dispatchEvent(new Event('input', { bubbles: true }))
    })
    const send = () => act(async () => { note().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true })) })
    // The first write is held where the slot's batch is written.
    const undo = await import('../../lib/undo')
    const real = undo.applyBatch
    const asked: (string | undefined)[] = []
    let release = () => {}
    const held = new Promise<void>((res) => { release = res })
    const spy = vi.spyOn(undo, 'applyBatch').mockImplementation(async (changes, opts) => {
      asked.push(noteOf(changes))
      // Held inside the save's transaction: Dexie.waitFor keeps it open meanwhile.
      if (noteOf(changes) === 'Bring the folder') await Dexie.waitFor(held)
      return real(changes, opts)
    })
    // The field's text each time a write is asked: the first write's text never comes back.
    const seen: string[] = []
    try {
      await write('Bring the folder')
      await send()
      await waitFor(() => asked.includes('Bring the folder'), 'the first write asked')
      await write('')
      await send()
      expect(note().value).toBe('')
      release()
      for (let i = 0; i < 20 && !asked.includes(''); i++) { seen.push(note().value); await flush() }
      await waitFor(async () => (await db.slots.get(id))?.note === '' && note().value === '', 'cleared')
      expect(asked).toEqual(['Bring the folder', ''])
      expect(seen.every((v) => v === '')).toBe(true)
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('an earlier save that fails after a later one was sent gives nothing back and says nothing', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const note = () => q<HTMLTextAreaElement>('[data-slot-note]')!
    const write = (v: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note(), v)
      note().dispatchEvent(new Event('input', { bubbles: true }))
    })
    const send = () => act(async () => { note().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true })) })
    const undo = await import('../../lib/undo')
    const real = undo.applyBatch
    let fail = () => {}
    const held = new Promise<void>((_, rej) => { fail = () => rej(new Error('Storage is full.')) })
    const spy = vi.spyOn(undo, 'applyBatch').mockImplementation(async (changes, opts) => {
      if (noteOf(changes) === 'A') await Dexie.waitFor(held)
      return real(changes, opts)
    })
    try {
      await write('A')
      await send()
      await write('B')
      await send()
      fail()
      await waitFor(async () => (await db.slots.get(id))?.note === 'B', 'B saved')
      await flush()
      expect(note().value).toBe('B')
      expect(q('[data-slot-note-error]')).toBeNull()
    } finally { spy.mockRestore() }
    await r.unmount()
  })

  it('a slot under a +N marker opens from its row, and the dialog stays with its unsaved note when Week turns into the agenda', async () => {
    // Five slots at one time: one is drawn past the lanes, in the overflow list.
    const ids: string[] = []
    for (const title of ['A', 'B', 'C', 'D', 'E']) ids.push((await createSlot({ date: DAY, start: '16:00', minutes: 60, title })).id)
    let width = 1280
    const listeners = new Set<() => void>()
    window.matchMedia = ((q: string) => ({ get matches() { return minWidthPx(q) <= width }, media: q, onchange: null, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f), addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    navigate({ view: 'week', date: DAY }, { replace: true })
    const r = await render(<CalendarView mode="week" date={DAY} />)
    await waitFor(() => !!q('[data-overflow]'), 'the +N marker')
    await click(q('[data-overflow]')!)
    await waitFor(() => !!q('[data-overflow-slot] button'), 'the overflow row')
    await click(q('[data-overflow-slot] button')!)
    await waitFor(() => !!q('[data-slot-note]'), 'the dialog')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Unsaved')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    width = 390
    await act(async () => { for (const f of listeners) f() })
    await waitFor(() => !q('[data-overflow]'), 'the agenda')
    expect(q<HTMLTextAreaElement>('[data-slot-note]')?.value).toBe('Unsaved')
    await r.unmount()
  })

  it('with touch, Back while a note fails to save keeps the dialog, and the next Back still belongs to it', async () => {
    window.matchMedia = ((q: string) => ({ matches: q === '(pointer: coarse)' || minWidthPx(q) <= 1280, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    const { id } = await slot()
    const slots = await import('../../lib/slots')
    const spy = vi.spyOn(slots, 'saveSlotNote').mockRejectedValue(new Error('Storage is full.'))
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot="${id}"]`), 'the slot')
    await act(async () => { q(`[data-slot="${id}"]`)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    await waitFor(() => order().length === 3, 'the dialog')
    const mark = () => (history.state as { overlay?: number } | null)?.overlay ?? 0
    await waitFor(() => mark() > 0, 'the dialog owns a Back entry')
    const note = q<HTMLTextAreaElement>('[data-slot-note]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Bring the folder')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => history.back())
    await waitFor(() => q('[data-slot-note-error]')?.textContent === 'Storage is full.', 'the error')
    expect(q(`[data-slot-dialog="${id}"]`)).not.toBeNull()
    await waitFor(() => mark() > 0, 'a Back entry again')
    expect(location.pathname).toBe(`/day/${DAY}`)
    spy.mockRestore()
    await r.unmount()
  })

  it('Open slot in its popover opens it too', async () => {
    const { id } = await slot()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => !!q(`[data-slot-name="${id}"]`), 'the slot')
    await click(q(`[data-slot-name="${id}"]`)!)
    await waitFor(() => !!q('[data-slot-open]'), 'Open slot')
    await click(q('[data-slot-open]')!)
    await waitFor(() => !!q(`[data-slot-dialog="${id}"]`), 'the dialog')
    await r.unmount()
  })
})

describe('moveBefore', () => {
  it('dropped just after the row above, a row stays where it is', () => {
    expect(moveBefore(['a', 'b', 'c'], 'b', 'b')).toEqual(['a', 'b', 'c'])
    expect(moveBefore(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a'])
  })
})
