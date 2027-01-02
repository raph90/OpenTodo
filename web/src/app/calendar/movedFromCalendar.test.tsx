// @vitest-environment happy-dom
// A moved occurrence in the calendar (OpenSpec change moved-occurrence-mark): its block and its
// date-only row show the series date it came from; the series shows none.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { occurrenceId } from '../../lib/ids'
import { moveOccurrenceFromView } from '../../lib/occurrenceActions'
import { createTask, resetDeviceId } from '../../lib/ops'
import { render, spokenText, visibleText, waitFor } from '../../ui/test-utils'
import { CalendarView } from '../CalendarView'
import { resetPanel } from '../panel'

const DAY = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetPanel()
})

async function moved(time?: string) {
  const id = await createTask({ title: 'Wash cloths', due: { date: '2026-10-10', ...(time ? { time } : {}) }, recurrence: 'every saturday' })
  await moveOccurrenceFromView(id, '2026-10-10', DAY, time ?? null)
  return { id, rec: occurrenceId(id, '2026-10-10') }
}

describe('a moved occurrence in the calendar', () => {
  it('its timed block shows "from" its series date and says it (moved-occurrence-mark)', async () => {
    const { rec } = await moved('11:45')
    const r = await render(<CalendarView mode="day" />)
    const block = () => r.container.querySelector(`[data-block="${rec}"]`)
    await waitFor(() => !!block(), 'the moved block')
    expect(visibleText(block()!.querySelector('[data-moved-from]')!)).toBe('from Sat, Oct 10')
    expect(spokenText(block()!)).toContain('Wash cloths, moved from Saturday, October 10')
    await r.unmount()
  })

  it('its date-only row shows the pill; the series row on its own day shows none (moved-occurrence-mark)', async () => {
    const { id, rec } = await moved()
    const r = await render(<CalendarView mode="week" />)
    const lane = (x: string) => r.container.querySelector(`[data-lane-task="${x}"]`)
    await waitFor(() => !!lane(rec), 'the moved row')
    expect(lane(rec)!.querySelector('[data-moved-from="2026-10-10"]')).not.toBeNull()
    expect(spokenText(lane(rec)!)).toContain('moved from Saturday, October 10')
    await waitFor(() => !!r.container.querySelector(`[data-cal-id="${id}"], [data-projected^="proj:${id}:"]`), 'the series')
    expect(r.container.querySelectorAll('[data-moved-from]')).toHaveLength(1)
    await r.unmount()
  })

  it('a short block\'s pill is compact, on the block\'s own line height (PR 223 review)', async () => {
    const id = await createTask({ title: 'Wash cloths', due: { date: '2026-10-10', time: '11:45' }, recurrence: 'every saturday', estimate_minutes: 15 })
    await moveOccurrenceFromView(id, '2026-10-10', DAY, '11:45')
    const rec = occurrenceId(id, '2026-10-10')
    const r = await render(<CalendarView mode="day" />)
    const pill = () => r.container.querySelector(`[data-block="${rec}"] [data-moved-from]`)
    await waitFor(() => !!pill(), 'the pill')
    expect(pill()!.hasAttribute('data-compact')).toBe(true)
    expect(pill()!.className).toContain('leading-[inherit]')
    expect(pill()!.className).not.toMatch(/\bpy-/)
    await r.unmount()
  })
})
