// @vitest-environment happy-dom
// Schedule a task from an Activities row (OpenSpec change activity-schedule-task): the row's
// calendar opens the quick-add sheet with the activity as a set chip, undated; the new task is
// linked to it, unless the chip's × dropped it or the line names another activity with `&`.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createActivity } from '../../../lib/activityActions'
import { db } from '../../../lib/db'
import { setHabitsOn } from '../../../lib/habitPrefs'
import { resetDeviceId } from '../../../lib/ops'
import type { User } from '../../../lib/types'
import { click, minWidthPx, render, type, waitFor } from '../../../ui/test-utils'
import { navigate } from '../../router'
import { Shell } from '../../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia
let width = 1280

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  await setHabitsOn(true)
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

const field = () => document.querySelector<HTMLTextAreaElement>('[data-quick-add-sheet] textarea[aria-label="Add a task"]')
const chip = () => document.querySelector<HTMLElement>('[data-quick-add-sheet] [data-sheet-chip="activity"]')
const links = async (taskId: string) => (await db.effects.toArray()).filter((e) => !e.deleted_at && e.source_kind === 'task' && e.source_id === taskId && e.target_kind === 'activity').map((e) => e.target_id)

async function openFrom(activityId: string) {
  navigate({ view: 'habits', tab: 'activities' })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector(`[data-activity-schedule="${activityId}"]`), 'the row’s Schedule a task')
  await click(document.querySelector(`[data-activity-schedule="${activityId}"]`)!)
  await waitFor(() => !!field() && !!chip(), 'the sheet with the activity chip')
  return r
}

async function add(text: string) {
  await type(field()!, text)
  await click(document.querySelector('[data-sheet-send]')!)
  await waitFor(async () => (await db.tasks.filter((t) => t.title === text.split(' ')[0] || t.title === text).count()) > 0, 'the task')
}

describe('Schedule a task from an activity', () => {
  for (const w of [1280, 390]) {
    it(`links the new task to the activity and leaves it undated (${w} px)`, async () => {
      width = w
      const run = await createActivity({ title: 'Deep work', serving: 1, unit: '' })
      const r = await openFrom(run)
      expect(chip()!.textContent).toContain('Deep work')
      await add('Stretch')
      const task = (await db.tasks.toArray()).find((t) => t.title === 'Stretch')!
      expect(task.due ?? null).toBeNull()
      expect(await links(task.id)).toEqual([run])
      await r.unmount()
    })
  }

  it('a long name stays within the sheet, its × in view', async () => {
    const long = await createActivity({ title: 'A'.repeat(140), serving: 1, unit: '' })
    const r = await openFrom(long)
    expect(chip()!.className).toContain('max-w-full')
    expect(chip()!.querySelector('.truncate')).toBeTruthy()
    expect(chip()!.querySelector('button')).toBeTruthy()
    await r.unmount()
  })

  it('the chip’s × adds the task without the link', async () => {
    const run = await createActivity({ title: 'Deep work', serving: 1, unit: '' })
    const r = await openFrom(run)
    await click(chip()!.querySelector('button')!)
    await waitFor(() => !chip(), 'the chip removed')
    await add('Stretch')
    const task = (await db.tasks.toArray()).find((t) => t.title === 'Stretch')!
    expect(await links(task.id)).toEqual([])
    await r.unmount()
  })

  it('an activity named with & in the line wins over the chip', async () => {
    const run = await createActivity({ title: 'Deep work', serving: 1, unit: '' })
    const swim = await createActivity({ title: 'Swim', serving: 1, unit: '' })
    const r = await openFrom(run)
    await type(field()!, 'Pool &swim')
    await waitFor(() => chip()?.textContent?.includes('swim') || chip()?.textContent?.includes('Swim') || false, 'the typed activity’s chip')
    await click(document.querySelector('[data-sheet-send]')!)
    await waitFor(async () => (await db.tasks.filter((t) => t.title === 'Pool').count()) > 0, 'the task')
    const task = (await db.tasks.toArray()).find((t) => t.title === 'Pool')!
    expect(await links(task.id)).toEqual([swim])
    await r.unmount()
  })
})
