// @vitest-environment happy-dom
// Pinned notes in the sidebar (OpenSpec change steady-sidebar, app-shell "Favourites group"):
// in the Favourites group with the other pins, on every screen; renamed after sync, reordered
// among the pins and unpinned from the menu, gone while in the Trash.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { isFavourite, pin } from '../lib/favourites'
import { createNote, trashNote } from '../lib/noteOps'
import { applyOps, createProject, resetDeviceId } from '../lib/ops'
import type { Op, User } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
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
afterEach(() => { vi.unstubAllGlobals(); resetSidebarLayout() })

const favRows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-favourite-row]')].map((b) => b.getAttribute('data-favourite-row') ?? '')
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((el) => el.textContent?.includes(label))!

describe('pinned notes in Favourites (steady-sidebar)', () => {
  it('Pinned note: in Favourites on a task screen and on Notes, renamed after sync, opening the note', async () => {
    const p = await createProject({ name: 'Home' })
    const wifi = await createNote({ title: 'Wi-Fi' })
    await pin('project', p)
    await pin('note', wifi)
    for (const route of [{ view: 'inbox' }, { view: 'notes' }] as const) {
      const r = await render(<Sidebar route={route} user={user} />)
      await waitFor(() => favRows(r.container).join('|') === `project:${p}|note:${wifi}`, `the pins on ${route.view}`)
      await r.unmount()
    }
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const row = () => r.container.querySelector<HTMLElement>(`[data-favourite-row="note:${wifi}"]`)
    await waitFor(() => !!row()?.textContent?.includes('Wi-Fi'), 'the note')
    await applyOps([{ id: 'r1', entity: 'note', entityId: wifi, field: 'title', value: 'Home Wi-Fi', ts: Date.now() + 10_000, device: '~phone' } as unknown as Op])
    await waitFor(() => !!row()?.textContent?.includes('Home Wi-Fi'), 'the rename')
    await click(row()!.querySelector('button') ?? row()!)
    expect(location.pathname).toBe(`/notes/${wifi}`)
    await r.unmount()
  })

  it('reorders among the pins and unpins from its menu; a note in the Trash is not shown', async () => {
    const p = await createProject({ name: 'Home' })
    const wifi = await createNote({ title: 'Wi-Fi' })
    const pack = await createNote({ title: 'Packing' })
    const old = await createNote({ title: 'Old' })
    await pin('note', pack)
    await pin('project', p)
    await pin('note', wifi)
    await pin('note', old)
    await trashNote(old)
    const r = await render(<Sidebar route={{ view: 'notes' }} user={user} />)
    await waitFor(() => favRows(r.container).join('|') === `note:${pack}|project:${p}|note:${wifi}`, 'the live pins')
    await click(r.container.querySelector('button[aria-label="Menu for note Wi-Fi"]')!)
    await waitFor(() => !!menuItem('Move up'), 'the menu')
    await click(menuItem('Move up'))
    await waitFor(() => favRows(r.container).join('|') === `note:${pack}|note:${wifi}|project:${p}`, 'moved up past the project')
    await click(r.container.querySelector('button[aria-label="Menu for note Wi-Fi"]')!)
    await waitFor(() => !!menuItem('Unpin from sidebar'), 'the menu')
    await click(menuItem('Unpin from sidebar'))
    await waitFor(() => favRows(r.container).join('|') === `note:${pack}|project:${p}`, 'unpinned')
    expect(isFavourite(await db.userPrefs.get('me'), 'note', wifi)).toBe(false)
    // The trashed note's entry stays, so a restore brings it back.
    expect((await db.userPrefs.get('me'))!.favourites).toContain(`note:${old}`)
    await r.unmount()
  })
})
