// @vitest-environment happy-dom
// A save that finishes late never closes a form opened after it (sidebar-add-subproject;
// found as a CI timing failure on PR 150): the draft typed in the new form is kept.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, flush, render, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { Sidebar } from './Sidebar'
import { resetSidebarLayout } from './sidebarLayout'

// The first save's last step waits until the test lets it go.
const gate = vi.hoisted(() => ({ release: () => {}, hold: false, held: 0, done: 0 }))
vi.mock('../lib/projects', async (real) => {
  const mod = await real<typeof import('../lib/projects')>()
  return {
    ...mod,
    toggleCollapsedProject: async (id: string, force?: boolean) => {
      const held = gate.hold
      if (held) { gate.held++; await new Promise<void>((r) => { gate.release = r }) }
      const out = await mod.toggleCollapsedProject(id, force)
      if (held) gate.done++
      return out
    },
  }
})

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
  Element.prototype.scrollIntoView = function () {}
})

it('a sub-project form opened while the last save finishes keeps its draft', async () => {
  const work = await createProject({ name: 'Work' })
  const r = await render(<aside data-sidebar><Sidebar route={{ view: 'inbox' }} user={user} /></aside>)
  const form = () => r.container.querySelector<HTMLFormElement>('form[data-new-project-form]')
  await waitFor(() => !!r.container.querySelector(`[data-add-subproject="${work}"]`), "Work's +")
  await click(r.container.querySelector<HTMLElement>(`[data-add-subproject="${work}"]`)!)
  await waitFor(() => !!form(), 'the form')
  await type(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!, 'Clients')
  gate.hold = true
  await click([...form()!.querySelectorAll('button')].find((b) => b.textContent === 'Create')!)
  await waitFor(async () => !!(await db.projects.toArray()).find((p) => p.name === 'Clients'), 'Clients created')
  // The first save still waits; a new form opens and takes a name.
  gate.hold = false
  await click(r.container.querySelector<HTMLElement>(`[data-add-subproject="${work}"]`)!)
  await waitFor(() => !!form() && form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!.value === '', 'a fresh form')
  await type(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!, 'Drafts')
  expect(gate.held).toBe(1)
  gate.release()
  await waitFor(() => gate.done === 1, 'the first save finished')
  await flush()
  expect(form()).not.toBeNull()
  expect(form()!.querySelector<HTMLInputElement>('input[placeholder="Project name"]')!.value).toBe('Drafts')
  await r.unmount()
})
