// @vitest-environment happy-dom
// Hiding slots from the Show menu (fork: calendar-show-filter) draws none, but re-planning still
// steps around every slot of today (calendar-slots D8).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { calendarShow, parseHidden } from '../../lib/calendarShow'
import { resetDeviceId } from '../../lib/ops'
import { createSlot } from '../../lib/slots'
import { render, waitFor } from '../../ui/test-utils'
import { useSlotViews } from './useCalendarSlots'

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
})
