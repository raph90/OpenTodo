// @vitest-environment happy-dom
// A goal's description (OpenSpec change goal-description, task 3.2): nothing on an
// empty goal but "Add description" in the header, rendered above the period switch,
// Shift+P opens it in place and Esc saves and closes, and a long one folds per device.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../../lib/db'
import { createGoal } from '../../lib/goalActions'
import { mutate, resetDeviceId } from '../../lib/ops'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { GoalPage } from './GoalPage'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const note = () => document.querySelector('[data-goal-note]')
const addDescription = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes('Add description'))

describe('goal description', () => {
  it('an empty goal shows no description, and Add description opens the editor', async () => {
    const id = await createGoal({ title: 'Sleep', start_date: null, target_date: null })
    const page = await render(<GoalPage id={id} />)
    await waitFor(() => !!document.querySelector('[data-goal-more]'), 'More actions')
    expect(note()).toBeNull()
    await click(document.querySelector('[data-goal-more]')!)
    await waitFor(() => !!addDescription(), 'Add description')
    await click(addDescription()!)
    await waitFor(() => note()?.getAttribute('data-goal-note') === 'editing', 'editor open')
    await page.unmount()
  })

  it('renders above the period switch and Shift+P opens it; Esc keeps the text', async () => {
    const id = await createGoal({ title: 'Sleep', start_date: null, target_date: null })
    await mutate('goal', id, { description: 'Why: sleep is the base of everything' })
    const page = await render(<GoalPage id={id} />)
    await waitFor(() => note()?.getAttribute('data-goal-note') === 'open', 'rendered')
    const period = document.querySelector('[role="radiogroup"], [aria-label="Period"]')!
    expect(note()!.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await key(document.body, 'P', { shiftKey: true })
    await waitFor(() => !!document.querySelector('[data-goal-note] [role="textbox"]'), 'editor')
    await key(document.querySelector<HTMLElement>('[data-goal-note] [role="textbox"]')!, 'Escape')
    await waitFor(() => note()?.getAttribute('data-goal-note') === 'open', 'closed')
    expect(note()!.textContent).toContain('sleep is the base')
    await page.unmount()
  })

  it('folds a long description per device', async () => {
    const id = await createGoal({ title: 'Long', start_date: null, target_date: null })
    await mutate('goal', id, { description: Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`).join('\n\n') })
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return 600 } })
    const page = await render(<GoalPage id={id} />)
    await waitFor(() => note()?.getAttribute('data-goal-note') === 'folded', 'folded')
    await click([...document.querySelectorAll('[data-goal-note] button')].find((b) => b.textContent === 'Show more')!)
    await waitFor(() => note()?.getAttribute('data-goal-note') === 'open', 'unfolded')
    expect(await getMeta(`goal-note-folded:${id}`, true)).toBe(false)
    if (desc) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', desc)
    await page.unmount()
  })
})
