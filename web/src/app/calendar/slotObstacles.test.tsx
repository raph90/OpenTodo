// @vitest-environment happy-dom
// Hiding slots from the Show menu (fork: calendar-show-filter) draws none, but re-planning still
// steps around every slot of today (calendar-slots D8).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { calendarShow, parseHidden } from '../../lib/calendarShow'
import { resetDeviceId } from '../../lib/ops'
import { addTaskToSlot, createSlot } from '../../lib/slots'
import { createTask } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { useSlotIndex, useSlotViews, withSlotLoad } from './useCalendarSlots'
import { dayLoadProjections } from './DayColumn'
import type { DayData } from '../../lib/calendarDays'
import type { Projection } from '../../lib/occurrences'
import { instanceId } from '../../lib/habitInstances'

const DAY = '2026-10-14'
const hiddenSlots = calendarShow(parseHidden('slots'), () => undefined)
let got: ReturnType<typeof useSlotViews> | null = null
function Probe() {
  got = useSlotViews([DAY], new Map(), DAY, true, hiddenSlots)
  return null
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})

describe('hidden slots', () => {
  it('are not drawn and still block re-planning', async () => {
    await createSlot({ title: 'Admin', date: DAY, start: '13:00', minutes: 60 })
    const r = await render(<Probe />)
    await waitFor(() => (got?.obstacles.length ?? 0) === 1, 'the obstacle')
    expect(got!.obstacles).toEqual([{ start: 13 * 60, end: 14 * 60 }])
    expect(got!.slotViews.get(DAY) ?? []).toEqual([])
    await r.unmount()
  })

  it("keep every task for moves and capacity while the Show menu hides them", async () => {
    const slot = await createSlot({ title: 'Admin', date: DAY, start: '13:00', minutes: 60 })
    const held = await createTask({ title: 'File receipts', due: { date: DAY, time: '13:00' }, estimate_minutes: 15 })
    await addTaskToSlot(slot.id, held)
    // A task without an estimate: the slot covers its time, hidden or not.
    const loose = await createTask({ title: 'Sort post', due: { date: DAY, time: '13:00' } })
    await addTaskToSlot(slot.id, loose)
    const taskMap = new Map<string, Task>([[held, (await db.tasks.get(held))!], [loose, (await db.tasks.get(loose))!]])
    for (const hidden of ['tasks', 'slots']) {
      const show = calendarShow(parseHidden(hidden), () => undefined)
      let index: ReturnType<typeof useSlotIndex> | null = null
      let views: ReturnType<typeof useSlotViews> | null = null
      const Index = () => {
        views = useSlotViews([DAY], taskMap, DAY, true, show)
        index = useSlotIndex(views.allSlots)
        return null
      }
      const r = await render(<Index />)
      await waitFor(() => (index?.slotIndex.size ?? 0) === 1, `the index with ${hidden} hidden`)
      // Drawn without the task (or the slot), but a move of the slot takes the task along, and the task still knows its slot.
      expect(index!.slotIndex.get(`slot:${slot.id}`)!.open.map((x) => x.id).sort()).toEqual([held, loose].sort())
      expect(index!.heldBy.get(held)?.slot.id).toBe(slot.id)
      expect((views!.slotViews.get(DAY) ?? []).flatMap((v) => v.open)).toEqual([])
      // The day still counts the whole hour the slot reserves.
      const [day] = withSlotLoad([{ date: DAY, slots: new Map(), projected: new Map() } as never], views!.allSlots)
      expect(day.slotLoad).toEqual({ extra: 45, covered: 1 })
      await r.unmount()
    }
  })

  it('a habit inside a hidden slot is not counted twice', async () => {
    await createSlot({ title: 'Admin', date: DAY, start: '13:00', minutes: 60 })
    const views = await new Promise<ReturnType<typeof useSlotViews>>((done) => {
      const P = () => { const v = useSlotViews([DAY], new Map(), DAY, true, hiddenSlots); if (v.allSlots.get(DAY)?.length) done(v); return null }
      void render(<P />)
    })
    const habit = (id: string, start: number) => [id, { block: { id, start, end: start + 15 }, projection: { id, date: DAY, habit: true, estimate_minutes: 15 } as unknown as Projection }] as const
    // Slots hidden: the habit at 13:15 is drawn as its own block, the one at 15:00 is outside every slot.
    const base = { date: DAY, slots: new Map(), projected: new Map([habit('in', 13 * 60 + 15), habit('out', 15 * 60)]), laneProjected: [], spans: [] } as unknown as DayData
    const [day] = withSlotLoad([base], views.allSlots)
    expect(dayLoadProjections(day).map((p) => p.id)).toEqual(['out'])
  })

  it('a habit instance put in a hidden slot is the slot\'s, whatever its time', async () => {
    const { id } = await createSlot({ title: 'Admin', date: DAY, start: '13:00', minutes: 60 })
    const listed = instanceId('h1', DAY, '18:00')
    await db.slots.update(id, { task_ids: [listed] })
    const views = await new Promise<ReturnType<typeof useSlotViews>>((done) => {
      const P = () => { const v = useSlotViews([DAY], new Map(), DAY, true, hiddenSlots); if (v.allSlots.get(DAY)?.[0]?.instanceIds.length) done(v); return null }
      void render(<P />)
    })
    const x = { block: { id: 'in', start: 18 * 60, end: 18 * 60 + 15 }, projection: { id: 'in', date: DAY, habit: true, estimate_minutes: 15, instance: { seriesId: 'h1', date: DAY, time: '18:00' } } as unknown as Projection }
    const base = { date: DAY, slots: new Map(), projected: new Map([['in', x]]), laneProjected: [], spans: [] } as unknown as DayData
    expect(dayLoadProjections(withSlotLoad([base], views.allSlots)[0]).map((p) => p.id)).toEqual([])
  })
})
