// @vitest-environment happy-dom
// The project note (OpenSpec change project-notes, tasks 4.1-4.4): rendered at
// the top of the project, "Add a note" in the project menu for editors and nothing
// for viewers on an empty note, Shift+P opens the editor and Esc returns, folding per device, and a
// note above the board too.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../lib/db'
import { createProject, resetDeviceId, updateProject } from '../lib/ops'
import { saveViewMode } from '../lib/sections'
import { act } from 'react'
import { click, flush, key, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const note = (root: ParentNode) => root.querySelector('[data-project-note]')

/** Dispatch and let React settle, so the next line sees the result. */
const fire = (el: Element, e: Event) => act(async () => { el.dispatchEvent(e) })

describe('project note', () => {
  it('renders the note above the list and the board', async () => {
    const p = await createProject({ name: 'Trip' })
    await updateProject(p, { description: '## Packing\n\n- [ ] Passport' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.textContent?.includes('Packing') ?? false)
    await r.unmount()
    await saveViewMode(p, 'board')
    const b = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(b.container)?.textContent?.includes('Packing') ?? false)
    await b.unmount()
  })

  it('offers "Add a note" in the project menu to an editor, never as a row, and nothing to a viewer on an empty note (header-diet)', async () => {
    const p = await createProject({ name: 'Empty' })
    let r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    const menu = () => r.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="Project menu"]')
    await waitFor(() => !!menu())
    expect(note(r.container)).toBeNull()
    await click(menu()!)
    const add = () => document.querySelector<HTMLElement>('[data-menu-label="Add a note"]')
    await waitFor(() => !!add())
    await click(add()!)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'editing')
    await r.unmount()
    await db.memberships.put({ projectId: p, role: 'viewer', ownerId: 'someone', members: [] })
    r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => r.container.querySelector('[data-list-page]') !== null)
    await waitFor(() => note(r.container) === null)
    await r.unmount()
  })

  it('Shift+P opens the editor in place; Esc closes it with the note kept', async () => {
    const p = await createProject({ name: 'Keys' })
    await updateProject(p, { description: 'Remember the keys' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    await key(document.body, 'P', { shiftKey: true })
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'editing')
    await waitFor(() => !!r.container.querySelector('[data-project-note] [role="textbox"]'))
    const box = r.container.querySelector<HTMLElement>('[data-project-note] [role="textbox"]')!
    await key(box, 'Escape')
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    expect(note(r.container)!.textContent).toContain('Remember the keys')
    await r.unmount()
  })

  it('leaving the note ends editing: a completed click outside or focus moving out; not its own menu, a scroll or a press elsewhere; there is no Done button', async () => {
    const p = await createProject({ name: 'Keys' })
    await updateProject(p, { description: 'Remember the keys' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    const editing = () => note(r.container)?.getAttribute('data-project-note') === 'editing'
    const open = async () => {
      await key(document.body, 'P', { shiftKey: true })
      await waitFor(() => !!r.container.querySelector('[data-project-note] [role="textbox"]'))
    }
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    await open()
    expect([...note(r.container)!.querySelectorAll('button')].some((b) => b.textContent === 'Done')).toBe(false)
    // Its own More formatting menu, portalled outside the note: pressing and clicking there is not leaving.
    const toggle = note(r.container)!.querySelector<HTMLElement>('.formatting-toggle')
    if (toggle && toggle.getAttribute('aria-pressed') !== 'true') await click(toggle)
    await waitFor(() => !!note(r.container)!.querySelector('[data-toolbar-more]'), 'More formatting')
    await click(note(r.container)!.querySelector<HTMLElement>('[data-toolbar-more]')!)
    await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!
    expect(note(r.container)!.contains(menu)).toBe(false)
    await fire(menu, new PointerEvent('pointerdown', { bubbles: true }))
    await fire(menu, new MouseEvent('click', { bubbles: true, button: 0 }))
    expect(editing()).toBe(true)
    await key(menu, 'Escape')
    // A touch scroll that starts outside: a press, then pointercancel, no click. Still editing.
    await fire(document.body, new PointerEvent('pointerdown', { bubbles: true }))
    await fire(document.body, new PointerEvent('pointercancel', { bubbles: true }))
    expect(editing()).toBe(true)
    // A right-click on the note (its context menu dismissed), then Tab to a control outside: leaving.
    const away = document.createElement('button')
    document.body.append(away)
    await fire(note(r.container)!.querySelector<HTMLElement>('[role="textbox"]')!, new PointerEvent('pointerdown', { bubbles: true, button: 2 }))
    await fire(note(r.container)!.querySelector<HTMLElement>('[role="textbox"]')!, new PointerEvent('pointerup', { bubbles: true, button: 2 }))
    await act(async () => { away.focus() })
    await waitFor(() => !editing(), 'Tab out after a right-click ends editing')
    away.remove()
    await open()
    // A right-click on a field outside that takes focus: a secondary press never leaves; Tab away later does.
    const field = document.createElement('input')
    const next = document.createElement('button')
    document.body.append(field, next)
    await fire(field, new PointerEvent('pointerdown', { bubbles: true, button: 2 }))
    await act(async () => { field.focus() })
    await fire(field, new PointerEvent('pointerup', { bubbles: true, button: 2 }))
    // Let the deferred focus decision run (a frame), then it must still be editing.
    await act(async () => { await new Promise(requestAnimationFrame) })
    expect(editing()).toBe(true)
    await act(async () => { next.focus() })
    await waitFor(() => !editing(), 'Tab on after the right-click ends editing')
    field.remove(); next.remove()
    await open()
    // A primary press released with no click (its target removed itself), then Tab outside: leaving.
    const out = document.createElement('button')
    document.body.append(out)
    await fire(note(r.container)!.querySelector<HTMLElement>('[role="textbox"]')!, new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    await fire(note(r.container)!.querySelector<HTMLElement>('[role="textbox"]')!, new PointerEvent('pointerup', { bubbles: true, button: 0 }))
    await waitFor(() => editing(), 'a release alone keeps editing')
    await act(async () => { out.focus() })
    await waitFor(() => !editing(), 'Tab out after a release without a click ends editing')
    out.remove()
    await open()
    // Focus going to an unrelated dialog that stops focus events at its root (the command palette): leaving.
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.addEventListener('focusin', (e) => e.stopPropagation())
    const input = document.createElement('input')
    dialog.append(input)
    document.body.append(dialog)
    await act(async () => { input.focus() })
    await waitFor(() => !editing(), 'focus in an unrelated dialog ends editing')
    dialog.remove()
    // Reopened (the loaded editor focuses itself), then a click inside and focus moving out by keyboard: leaving.
    await open()
    const box = note(r.container)!.querySelector<HTMLElement>('[role="textbox"]')!
    await fire(box, new PointerEvent('pointerdown', { bubbles: true }))
    // An inner control takes focus during the press (Formatting): no mark left for the next focus.
    const inner = note(r.container)!.querySelector<HTMLElement>('.formatting-toggle')!
    await act(async () => { inner.focus() })
    await fire(inner, new MouseEvent('click', { bubbles: true, button: 0 }))
    await flush()
    expect(editing()).toBe(true)
    const outside = document.createElement('button')
    document.body.append(outside)
    await act(async () => { outside.focus() })
    await waitFor(() => !editing(), 'Tab out after a click inside ends editing')
    // A control outside that stops its click: still leaving, after its own handler ran.
    await open()
    let ran = false
    outside.addEventListener('click', (e) => { ran = true; e.stopPropagation() })
    await fire(outside, new PointerEvent('pointerdown', { bubbles: true }))
    await fire(outside, new MouseEvent('click', { bubbles: true, button: 0 }))
    expect(ran).toBe(true)
    await waitFor(() => !editing(), 'a stopped click outside ends editing')
    outside.remove()
    // A completed click elsewhere: leaving, the note kept.
    await open()
    await fire(document.body, new PointerEvent('pointerdown', { bubbles: true }))
    expect(editing()).toBe(true)
    await fire(document.body, new MouseEvent('click', { bubbles: true, button: 0 }))
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    expect(note(r.container)!.textContent).toContain('Remember the keys')
    // Opened by a click on the note: that click, still on its way up, is not a click outside.
    const body = note(r.container)!.querySelector<HTMLElement>('[role="button"]')!
    await fire(body, new PointerEvent('pointerdown', { bubbles: true }))
    await click(body)
    await waitFor(() => !!r.container.querySelector('[data-project-note] [role="textbox"]'), 'opened by a click')
    await flush()
    expect(editing()).toBe(true)
    await r.unmount()
  })

  it('folds a long note per device', async () => {
    const p = await createProject({ name: 'Long' })
    await updateProject(p, { description: Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`).join('\n\n') })
    // happy-dom lays nothing out: report a tall body so the fold applies.
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return 600 } })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'folded')
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Show more')!)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    expect(await getMeta(`project-note-folded:${p}`, true)).toBe(false)
    if (desc) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', desc)
    await r.unmount()
  })

  // copy-code-block: a code block takes no slot in the note's corner. Its Copy button
  // sits at the block's own corner, so a note with no controls reserves no room for it.
  it("a code block's Copy button sits at the block's own corner", async () => {
    const p = await createProject({ name: 'Deploy' })
    await updateProject(p, { description: 'Run:\n\n```bash\nmake dev\n```' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => !!r.container.querySelector('[data-project-note] [data-code-copy]'))
    const frame = r.container.querySelector<HTMLElement>('[data-project-note] .notes-frame')!
    // Nothing to make room for: the block keeps the note's full width and the button
    // ends where the block does.
    expect(frame.getAttribute('data-corner')).toBeNull()
    expect(frame.style.getPropertyValue('--notes-corner')).toBe('')
    await r.unmount()
  })

  // note-outline "Read-only": a viewer's rendered note has the Outline button too.
  it('a viewer chooses a heading in the outline: focus moves to it and the note stays read-only', async () => {
    const p = await createProject({ name: 'Brief' })
    await updateProject(p, { description: '# Goals\n\nShip it\n\n## Budget\n\nSmall\n\n## Team\n\nFour people' })
    await db.memberships.put({ projectId: p, role: 'viewer', ownerId: 'someone', members: [] })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => !!r.container.querySelector('[data-project-note] [data-outline-open]'))
    await click(r.container.querySelector('[data-project-note] [data-outline-open]')!)
    await waitFor(() => document.querySelectorAll('[data-outline-item]').length === 3)
    await click(document.querySelectorAll<HTMLElement>('[data-outline-item]')[2])
    await waitFor(() => document.activeElement?.textContent === 'Team')
    expect(document.activeElement!.getAttribute('data-heading-level')).toBe('2')
    expect(r.container.querySelector('[data-project-note] [role="textbox"]')).toBeNull()
    await r.unmount()
  })
})
