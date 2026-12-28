// @vitest-environment happy-dom
// Dates… saves only what the person changed, and Undo keeps the dates rule
// (OpenSpec change project-dates; PR 159 review).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, createProject, resetDeviceId } from '../lib/ops'
import { setProjectDates } from '../lib/projectDates'
import { undoBatch } from '../lib/undo'
import { click, render, type, waitFor } from '../ui/test-utils'
import { ProjectDatesDialog } from './ProjectDatesDialog'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
})
afterEach(() => { vi.unstubAllGlobals() })

/** Another device's write of one field, newer than anything here. */
const synced = (id: string, field: string, value: unknown) =>
  applyOps([{ id: `o-${field}-${value}`, entity: 'project', entityId: id, field, value, ts: Date.now() + 60_000, device: 'other' }])

it('a start another device changed while Dates… stood open is kept when only the deadline is saved', async () => {
  const p = await createProject({ name: 'Launch' })
  await setProjectDates(p, { start: '2027-01-01', deadline: '2027-03-31' })
  const closed = vi.fn()
  const r = await render(<ProjectDatesDialog project={(await db.projects.get(p))!} onClose={closed} />)
  await synced(p, 'start_date', '2027-02-01')
  await type(document.querySelector<HTMLInputElement>('[data-project-deadline]')!, '2027-04-30')
  await click(document.querySelector<HTMLElement>('[data-project-dates-save]')!)
  await waitFor(() => closed.mock.calls.length > 0, 'saved')
  const row = (await db.projects.get(p))!
  expect([row.start_date, row.deadline]).toEqual(['2027-02-01', '2027-04-30'])
  await r.unmount()
})

it('an undo that would break the rule against dates synced since is skipped', async () => {
  const p = await createProject({ name: 'Launch' })
  await setProjectDates(p, { start: '2027-01-01', deadline: '2027-03-31' })
  const step = await setProjectDates(p, { deadline: '2027-04-30' })
  await synced(p, 'start_date', '2027-04-15')
  const res = await undoBatch(step.entry!.id)
  expect(res.skipped).toEqual(['Launch'])
  const row = (await db.projects.get(p))!
  expect([row.start_date, row.deadline]).toEqual(['2027-04-15', '2027-04-30'])
})

it("a save still waiting on the server's check, cancelled and Dates… opened again, does not close the new dialog (PR 166 review)", async () => {
  const p = await createProject({ name: 'Launch' })
  await db.memberships.put({ projectId: p, role: 'admin', ownerId: 'someone', members: [] })
  let answer!: () => void
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!String(url).endsWith('/dates-check')) throw new TypeError('offline')
    await new Promise<void>((done) => { answer = done })
    return new Response(JSON.stringify({ problem: null }), { status: 200, headers: { 'content-type': 'application/json' } })
  }))
  // The menu's one callback, as setDialog(null) is for both dialogs.
  const closed = vi.fn()
  const first = await render(<ProjectDatesDialog project={(await db.projects.get(p))!} onClose={closed} />)
  await type(document.querySelector<HTMLInputElement>('[data-project-deadline]')!, '2027-04-30')
  await click(document.querySelector<HTMLElement>('[data-project-dates-save]')!)
  await waitFor(() => !!answer, 'the check asked')
  await first.unmount()
  const second = await render(<ProjectDatesDialog project={(await db.projects.get(p))!} onClose={closed} />)
  answer()
  await waitFor(async () => (await db.projects.get(p))!.deadline === '2027-04-30', 'the first save written')
  expect(closed).not.toHaveBeenCalled()
  expect(document.querySelector('[data-project-dates-form]')).not.toBeNull()
  await second.unmount()
})

// project-sectors: Planned for shows while Time sectors is on (or the project has a sector), and saves the period.
it('plans a project for a period, and hides the choice while Time sectors is off', async () => {
  const p = await createProject({ name: 'Kitchen' })
  let r = await render(<ProjectDatesDialog project={(await db.projects.get(p))!} onClose={() => {}} />)
  expect(document.querySelector('[data-project-sector]')).toBeNull()
  await r.unmount()
  await db.userPrefs.put({ id: 'me', time_sectors: 'on' } as never)
  const closed = vi.fn()
  r = await render(<ProjectDatesDialog project={(await db.projects.get(p))!} onClose={closed} />)
  await waitFor(() => !!document.querySelector('[data-project-sector]'), 'picker')
  const select = document.querySelector<HTMLSelectElement>('[data-project-sector]')!
  const later = [...select.querySelectorAll('optgroup')][2].querySelector('option')!.value
  expect(later).toMatch(/^\d{4}-Q\d$/)
  select.value = later
  select.dispatchEvent(new Event('change', { bubbles: true }))
  await click(document.querySelector<HTMLElement>('[data-project-dates-save]')!)
  await waitFor(() => closed.mock.calls.length > 0, 'saved')
  expect((await db.projects.get(p))!.sector).toBe(later)
  await r.unmount()
})
