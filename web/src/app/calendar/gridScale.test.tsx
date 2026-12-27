// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_GRID_PREFS } from '../../lib/calendar'
import type { DayData } from '../../lib/calendarDays'
import { render } from '../../ui/test-utils'
import { DayColumn, HourGutter } from './DayColumn'
import { GridScaleContext } from './gridScale'

describe('the grid draws at the live scale (fork: calendar-zoom)', () => {
  it('outside a provider the gutter is upstream 48 px an hour', async () => {
    const r = await render(<HourGutter />)
    const labels = r.container.querySelectorAll<HTMLElement>('[data-hour-label]')
    expect(labels[1].style.top).toBe('48px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 48}px`)
    await r.unmount()
  })
  it('at 1.6 px a minute an hour is 96 px', async () => {
    const r = await render(<GridScaleContext value={1.6}><HourGutter /></GridScaleContext>)
    expect(r.container.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top).toBe('96px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 96}px`)
    await r.unmount()
  })
})

const day: DayData = {
  date: '2026-11-17', lane: [], blocks: new Map(), events: new Map(), slots: new Map(), allDay: [],
  projected: new Map(), laneProjected: [], spans: [], slotHabits: new Map(), timeBlocks: new Map(), blockPlace: new Map(), layout: { blocks: [], overflow: [] },
}

describe('the add gestures follow the live scale', () => {
  it('at 1.6 px a minute a double-click at 192 px adds at 02:00', async () => {
    const add = vi.fn()
    const r = await render(
      <GridScaleContext value={1.6}>
        <DayColumn day={day} prefs={DEFAULT_GRID_PREFS} isToday={false} nowMinutes={0}
          taskMap={new Map()} hueOf={() => 'blue'} subMap={new Map()} selectedId={null} draggingId={null}
          expanded={null} setExpanded={() => {}} preview={null} gestures={{ add, menuAt: vi.fn() }}
          onSelect={() => {}} onOpen={() => {}} onDragStart={() => {}} />
      </GridScaleContext>)
    const col = r.container.querySelector<HTMLElement>('[data-drop-day="2026-11-17"]')!
    expect(col.style.height).toBe(`${24 * 96}px`)
    // happy-dom places every box at 0, so clientY is the offset below the column's top.
    await act(async () => { col.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: 10, clientY: 192 })) })
    expect(add).toHaveBeenCalledWith({ date: '2026-11-17', start: 120 })
    await r.unmount()
  })
})

describe('grid lines at a pinched scale', () => {
  it('are drawn in minutes, an hour line every 60 and a fainter line every 15, whatever the scale', async () => {
    const { GridLines } = await import('./DayColumn')
    const r = await render(<GridLines />)
    const svg = r.container.querySelector('svg[data-grid-lines]')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 100 1440')
    const lines = [...svg.querySelectorAll('line')]
    expect(lines).toHaveLength(96)
    expect(lines.filter((l) => l.dataset.gridLine === 'hour').map((l) => Number(l.getAttribute('y1')))).toEqual(Array.from({ length: 24 }, (_, h) => h * 60))
    expect(lines.find((l) => l.getAttribute('y1') === '15')!.dataset.gridLine).toBe('quarter')
    await r.unmount()
  })
})
