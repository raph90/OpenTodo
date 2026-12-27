// @vitest-environment happy-dom
// "New project" from the Projects group's + menu (GitHub issue 997): the inline form sits
// under the last project, so with a long list it opens below the fold. Choosing the
// item brings the form into view and puts focus in its name field, on a phone too,
// where the menu is a bottom sheet over an inert app and the field's own autofocus
// cannot take focus.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, render, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { Sidebar } from './Sidebar'
import { resetSidebarLayout } from './sidebarLayout'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

const realMatchMedia = window.matchMedia
// Below 640 px nothing matches: a popover is a bottom sheet.
function phone() {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
}

// happy-dom does not keep focus out of an inert subtree; a browser does.
const realFocus = HTMLElement.prototype.focus
function honourInert() {
  vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, opts?: FocusOptions) {
    for (let el: HTMLElement | null = this; el; el = el.parentElement) if (el.inert) return
    realFocus.call(this, opts)
  })
}

let scrolled: Element[] = []
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
  scrolled = []
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this) }
})
afterEach(() => { window.matchMedia = realMatchMedia; vi.restoreAllMocks(); resetSidebarLayout() })

const scrolledForm = () => scrolled.some((el) => el.matches('form[data-new-project-form]'))
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(label))

async function openNewProject(container: HTMLElement) {
  for (let i = 0; i < 40; i++) await createProject({ name: `Project ${i}` })
  await waitFor(() => container.textContent!.includes('Project 39'), 'the projects')
  await click(container.querySelector('[data-sidebar-group="Projects"] button[aria-label="Add or fold projects"]')!)
  await waitFor(() => !!menuItem('New project'), 'the + menu')
  await click(menuItem('New project')!)
  const field = () => container.querySelector<HTMLInputElement>('input[placeholder="Project name"]')
  await waitFor(() => !!field() && document.activeElement === field(), 'focus in the name field')
  return field()!
}

describe('New project from the + menu (GitHub issue 997)', () => {
  it('on a phone the sheet closes, the name field takes focus and the form is scrolled into view', async () => {
    phone()
    honourInert()
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    // The app root is what a bottom sheet makes inert.
    r.container.id = 'root'
    const field = await openNewProject(r.container)
    expect(document.querySelector('[data-overlay="sheet"]')).toBeNull()
    expect(r.container.inert).toBe(false)
    const form = field.closest('form')!
    expect(scrolledForm()).toBe(true)
    expect(r.container.querySelector('[data-sidebar-scroll]')!.contains(form)).toBe(true)
    await r.unmount()
  })

  it('on a desktop the menu is a popover and the form comes into view the same way', async () => {
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    const field = await openNewProject(r.container)
    expect(field.closest('form')?.hasAttribute('data-new-project-form')).toBe(true)
    expect(scrolledForm()).toBe(true)
    await r.unmount()
  })
})

// new-project-top-level (GitHub issue 1759): a new project starts at the top level, whatever
// project is on screen, so projects created in a row are never nested in each other.
describe('a new project starts at the top level (GitHub issue 1759)', () => {
  async function createFromSidebar(r: Awaited<ReturnType<typeof render>>, name: string) {
    await click(r.container.querySelector('[data-sidebar-group="Projects"] button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('New project'), 'the + menu')
    await click(menuItem('New project')!)
    const field = () => r.container.querySelector<HTMLInputElement>('input[placeholder="Project name"]')
    await waitFor(() => !!field(), 'the name field')
    const form = field()!.closest('form')!
    expect(form.querySelector('[aria-label="Parent project: Top level"]')).not.toBeNull()
    await type(field()!, name)
    await click([...form.querySelectorAll('button')].find((b) => b.textContent === 'Create')!)
    let created: { id: string; parent_id: string | null } | undefined
    await waitFor(async () => !!(created = (await db.projects.toArray()).find((p) => p.name === name)), `${name} created`)
    return created!
  }

  it('creates top-level projects while a project is on screen, also several in a row', async () => {
    const work = await createProject({ name: 'Work' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'project', id: work }} user={user} /></aside>)
    await waitFor(() => r.container.textContent!.includes('Work'), 'the projects')
    const first = await createFromSidebar(r, 'Errands')
    expect(first.parent_id).toBeNull()
    // The app opens the new project after a create: the next one still starts at the top level.
    await r.rerender(<aside data-sidebar><Sidebar route={{ view: 'project', id: first.id }} user={user} /></aside>)
    const second = await createFromSidebar(r, 'Garden')
    expect(second.parent_id).toBeNull()
    await r.unmount()
  })

  it('picking a parent in the form still makes a sub-project, with the parent expanded', async () => {
    const work = await createProject({ name: 'Work' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => r.container.textContent!.includes('Work'), 'the projects')
    await click(r.container.querySelector('[data-sidebar-group="Projects"] button[aria-label="Add or fold projects"]')!)
    await waitFor(() => !!menuItem('New project'), 'the + menu')
    await click(menuItem('New project')!)
    const field = () => r.container.querySelector<HTMLInputElement>('input[placeholder="Project name"]')
    await waitFor(() => !!field(), 'the name field')
    await click(r.container.querySelector('button[aria-label="Parent project: Top level"]')!)
    const option = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.trim() === 'Work')
    await waitFor(() => !!option(), 'the Work option')
    await click(option()!)
    await waitFor(() => !!r.container.querySelector('button[aria-label="Parent project: Work"]'), 'Work as the parent')
    await type(field()!, 'Clients')
    await click([...field()!.closest('form')!.querySelectorAll('button')].find((b) => b.textContent === 'Create')!)
    let created: { id: string; parent_id: string | null } | undefined
    await waitFor(async () => !!(created = (await db.projects.toArray()).find((p) => p.name === 'Clients')), 'Clients created')
    expect(created!.parent_id).toBe(work)
    const item = (id: string) => r.container.querySelector(`[data-project-id="${id}"]`)?.closest('[role="treeitem"]')
    await waitFor(() => item(created!.id)?.getAttribute('aria-level') === '2', 'Clients one level under Work')
    expect(item(work)?.getAttribute('aria-expanded')).toBe('true')
    await r.unmount()
  })

  it("a project row's + opens the form under that row with it as the parent; the row's menu offers Add sub-project too (sidebar-add-subproject)", async () => {
    const work = await createProject({ name: 'Work' })
    await createProject({ name: 'Home' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector(`[data-add-subproject="${work}"]`), "Work's +")
    const plus = r.container.querySelector<HTMLButtonElement>(`[data-add-subproject="${work}"]`)!
    expect(plus.getAttribute('aria-label')).toBe('Add a sub-project to Work')
    await click(plus)
    const form = () => r.container.querySelector<HTMLFormElement>('form[data-new-project-form]')
    await waitFor(() => !!form(), 'the form')
    // Under Work's row, before Home's.
    const row = r.container.querySelector(`[data-project-row="${work}"]`)!
    expect(row.nextElementSibling?.contains(form())).toBe(true)
    // Inside the tree, a tree item of its own one level below Work: the tree holds only tree items.
    const item = row.nextElementSibling!
    expect(item.getAttribute('role')).toBe('treeitem')
    expect(item.getAttribute('aria-level')).toBe('2')
    expect(item.getAttribute('aria-label')).toBe('New sub-project of Work')
    expect([...row.parentElement!.children].every((c) => c.getAttribute('role') === 'treeitem')).toBe(true)
    expect(form()!.querySelector('button[aria-label="Parent project: Work"]')).not.toBeNull()
    expect(document.activeElement).toBe(form()!.querySelector('input[placeholder="Project name"]'))
    await type(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!, 'Clients')
    await click([...form()!.querySelectorAll('button')].find((b) => b.textContent === 'Create')!)
    let created: { parent_id: string | null } | undefined
    await waitFor(async () => !!(created = (await db.projects.toArray()).find((p) => p.name === 'Clients')), 'Clients created')
    expect(created!.parent_id).toBe(work)
    // The same from the row's menu, for touch and the keyboard.
    await click(r.container.querySelector<HTMLElement>('button[aria-label="Menu for project Work"]')!)
    await waitFor(() => !!menuItem('Add sub-project'), 'Add sub-project in the menu')
    await click(menuItem('Add sub-project')!)
    await waitFor(() => !!form()?.querySelector('button[aria-label="Parent project: Work"]'), 'the form again, under Work')
    // A name typed, then another parent picked: the form stays put and keeps the draft.
    await type(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!, 'Drafts')
    const draft = form()
    await click(form()!.querySelector<HTMLElement>('button[aria-label="Parent project: Work"]')!)
    const homeOption = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.trim() === 'Home')
    await waitFor(() => !!homeOption(), 'the Home option')
    await click(homeOption()!)
    await waitFor(() => !!form()?.querySelector('button[aria-label="Parent project: Home"]'), 'Home as the parent')
    expect(form()).toBe(draft)
    expect(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!.value).toBe('Drafts')
    await r.unmount()
  })

  it("a sub-project form keeps its row after a trip to Notes and back (sidebar-add-subproject; the sidebar stays the same, steady-sidebar)", async () => {
    await createProject({ name: 'Work' })
    const home = await createProject({ name: 'Home' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector(`[data-add-subproject="${home}"]`), "Home's +")
    await click(r.container.querySelector<HTMLElement>(`[data-add-subproject="${home}"]`)!)
    const name = () => r.container.querySelector<HTMLInputElement>('form[data-new-project-form] input[placeholder="Project name"]')
    await waitFor(() => !!name(), 'the form')
    await type(name()!, 'Garden')
    const segment = (id: string) => r.container.querySelector<HTMLElement>(`[data-destination="${id}"]`)!
    await click(segment('notes'))
    await r.rerender(<aside data-sidebar><Sidebar route={{ view: 'notes' }} user={user} /></aside>)
    // The sidebar is the same on Notes (steady-sidebar): the draft stays where it was.
    await waitFor(() => !!name(), 'the form on Notes')
    await click(segment('inbox'))
    await r.rerender(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!name(), 'the form back')
    expect(name()!.value).toBe('Garden')
    // Still under Home, not at the end of the tree.
    expect(r.container.querySelector(`[data-project-row="${home}"]`)!.nextElementSibling?.contains(name())).toBe(true)
    await r.unmount()
  })

  it("Find keeps focus while a sub-project draft's row is filtered away and back (sidebar-add-subproject)", async () => {
    await createProject({ name: 'Work' })
    const home = await createProject({ name: 'Home' })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector(`[data-add-subproject="${home}"]`), "Home's +")
    await click(r.container.querySelector<HTMLElement>(`[data-add-subproject="${home}"]`)!)
    const name = () => r.container.querySelector<HTMLInputElement>('form[data-new-project-form] input[placeholder="Project name"]')
    await waitFor(() => !!name(), 'the form')
    await type(name()!, 'Garden')
    await click(r.container.querySelector<HTMLElement>('button[aria-label="Find in the sidebar"]')!)
    const find = () => r.container.querySelector<HTMLInputElement>('input[aria-label="Find in the sidebar"]')
    await waitFor(() => document.activeElement === find(), 'Find focused')
    // Home filtered out: the form moves to the end, Find keeps focus.
    await type(find()!, 'Work')
    await waitFor(() => !r.container.querySelector(`[data-project-row="${home}"]`), 'Home filtered away')
    expect(name()!.value).toBe('Garden')
    expect(document.activeElement).toBe(find())
    // Home back: the form returns under it, Find still focused.
    await type(find()!, '')
    await waitFor(() => !!r.container.querySelector(`[data-project-row="${home}"]`), 'Home back')
    expect(name()!.value).toBe('Garden')
    expect(document.activeElement).toBe(find())
    await r.unmount()
  })

  it("a sub-project draft survives its row being folded away and back (sidebar-add-subproject)", async () => {
    const work = await createProject({ name: 'Work' })
    const clients = await createProject({ name: 'Clients', parent_id: work })
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    await waitFor(() => !!r.container.querySelector('button[aria-label="Expand Work"], button[aria-label="Collapse Work"]'), 'Work')
    const expand = r.container.querySelector<HTMLElement>('button[aria-label="Expand Work"]')
    if (expand) await click(expand)
    await waitFor(() => !!r.container.querySelector(`[data-add-subproject="${clients}"]`), "Clients' +")
    await click(r.container.querySelector<HTMLElement>(`[data-add-subproject="${clients}"]`)!)
    const field = () => r.container.querySelector<HTMLInputElement>('form[data-new-project-form] input[placeholder="Project name"]')
    await waitFor(() => !!field(), 'the form')
    await type(field()!, 'Acme')
    // Folding Work hides Clients, the form's row: the form moves to the end, the draft kept.
    await click(r.container.querySelector<HTMLElement>('button[aria-label="Collapse Work"]')!)
    await waitFor(() => !r.container.querySelector(`[data-project-row="${clients}"]`), 'Clients folded away')
    expect(field()!.value).toBe('Acme')
    await click(r.container.querySelector<HTMLElement>('button[aria-label="Expand Work"]')!)
    await waitFor(() => !!r.container.querySelector(`[data-project-row="${clients}"]`), 'Clients back')
    expect(r.container.querySelector(`[data-project-row="${clients}"]`)!.nextElementSibling?.contains(field())).toBe(true)
    expect(field()!.value).toBe('Acme')
    expect(r.container.querySelector('form[data-new-project-form] button[aria-label="Parent project: Work › Clients"]')).not.toBeNull()
    await r.unmount()
  })

  it('keeps the name and the Parent project field in the form that comes into view, the name focused', async () => {
    phone()
    const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
    const field = await openNewProject(r.container)
    const form = field.closest('form')!
    expect(scrolledForm()).toBe(true)
    expect(document.activeElement).toBe(field)
    expect(form.querySelector('[aria-label^="Parent project:"]')).not.toBeNull()
    await r.unmount()
  })
})

