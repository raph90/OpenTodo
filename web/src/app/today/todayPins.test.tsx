// @vitest-environment happy-dom
// Charts pinned to Today (fork change today-pins): a page's menu pins its chart, Today's
// Pinned strip shows it with its reading, and nothing shows while nothing is pinned.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { logicalToday } from '../../lib/dates'
import { setGoalsOn } from '../../lib/goalPrefs'
import { setHabitsOn } from '../../lib/habitPrefs'
import { createMeasure } from '../../lib/measureActions'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { parsePins, setTodayPin } from '../../lib/todayPins'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { click, render, waitFor } from '../../ui/test-utils'
import { TaskListView } from '../TaskListView'
import { MeasurePage } from '../goals/MeasurePage'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})

it('reads the pins it knows in order and keeps the rest when it pins and unpins', async () => {
  expect(parsePins(['stat:a', 'chart:x', 'habit:', 'measure:b'])).toEqual([{ kind: 'stat', id: 'a' }, { kind: 'measure', id: 'b' }])
  await db.userPrefs.put({ id: USER_PREFS_ID, today_pins: ['chart:x'] } as never)
  await setTodayPin('habit', 'h1', true)
  await setTodayPin('habit', 'h1', true)
  await setTodayPin('stat', 's1', true)
  expect((await db.userPrefs.get(USER_PREFS_ID))!.today_pins).toEqual(['chart:x', 'habit:h1', 'stat:s1'])
  await setTodayPin('habit', 'h1', false)
  expect((await db.userPrefs.get(USER_PREFS_ID))!.today_pins).toEqual(['chart:x', 'stat:s1'])
})

it('a measure pinned from its page and a habit show on Today in the pinned order; unpinned, the strip goes', async () => {
  await setGoalsOn(true)
  await setHabitsOn(true)
  const today = logicalToday()
  const read = await createTask({ title: 'Read', recurrence: 'every day', due: { date: today } })
  await updateTask(read, { habit: true })
  const weight = await createMeasure({ title: 'Weight', unit: 'kg', format: 'number', kind: 'read', places: 0, direction: 'down' })
  const page = await render(<MeasurePage id={weight} />)
  const more = () => page.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="More actions"]')
  await waitFor(() => !!more(), 'the menu')
  await click(more()!)
  await waitFor(() => !!document.querySelector('[data-today-pin-toggle="measure"]'), 'Pin to Today')
  expect(document.querySelector('[data-today-pin-toggle="measure"]')!.textContent).toContain('Pin to Today')
  await click(document.querySelector<HTMLElement>('[data-today-pin-toggle="measure"]')!)
  await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.today_pins?.includes(`measure:${weight}`) === true, 'pinned')
  await page.unmount()
  await setTodayPin('habit', read, true)
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const cards = () => [...r.container.querySelectorAll<HTMLElement>('[data-today-pins] [data-today-pin]')].map((c) => c.dataset.todayPin)
  await waitFor(() => cards().length === 2, 'two pins')
  expect(cards()).toEqual([`measure:${weight}`, `habit:${read}`])
  expect(r.container.querySelector(`[data-today-pin="measure:${weight}"]`)!.textContent).toContain('No reading')
  expect(r.container.querySelector(`[data-today-pin="habit:${read}"]`)!.textContent).toMatch(/days? this week/)
  await setTodayPin('measure', weight, false)
  await setTodayPin('habit', read, false)
  await waitFor(() => !r.container.querySelector('[data-today-pins]'), 'no strip')
  await r.unmount()
})

it('two pins made at once both stay', async () => {
  await Promise.all([setTodayPin('habit', 'h1', true), setTodayPin('stat', 's1', true)])
  expect([...(await db.userPrefs.get(USER_PREFS_ID))!.today_pins!].sort()).toEqual(['habit:h1', 'stat:s1'])
})

it('with Goals off, Today reads no goals for the strip', async () => {
  await setHabitsOn(true)
  const task = await createTask({ title: 'Call the bank', due: { date: logicalToday() } })
  const spy = vi.spyOn(db.goals, 'toArray')
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!r.container.querySelector(`[data-task-id="${task}"]`), "Today's row")
  expect(spy).not.toHaveBeenCalled()
  spy.mockRestore()
  await r.unmount()
})
