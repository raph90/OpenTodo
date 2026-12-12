// @vitest-environment happy-dom
// The first press on a trailing end before the span drag has loaded (multi-day-tasks D2):
// it waits for the module and then starts as any press would (fork: calendar-zoom Z8 guard).
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../../lib/types'
import { waitFor } from '../../ui/test-utils'
import * as spanDrag from './spanDrag'
import { startExtend } from './spanModel'

afterEach(() => {
  window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'touch' }))
  document.body.removeAttribute('data-span-dragging')
})

describe('startExtend before the drag has loaded', () => {
  it('does not replay the first touch when a pinch begins before the import resolves', async () => {
    const start = vi.spyOn(spanDrag, 'startSpanDrag')
    try {
      const task = { id: 't1', due: { date: '2026-11-03' } } as Task
      const press = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10, stopPropagation() {} }
      startExtend(press as unknown as React.PointerEvent, task, () => {})
      window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch' }))
      await vi.dynamicImportSettled()
      expect(start).not.toHaveBeenCalled()
    } finally {
      start.mockRestore()
    }
  })

  it('a primary touch still long-presses into a drag', async () => {
    const task = { id: 't1', title: 'Conference', due: { date: '2026-11-03' } } as unknown as Task
    const press = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 10, clientY: 10, stopPropagation() {} }
    startExtend(press as unknown as React.PointerEvent, task, () => {})
    await waitFor(() => document.body.hasAttribute('data-span-dragging'), 'the long press lifts the extension')
    expect(document.body.hasAttribute('data-span-dragging')).toBe(true)
  })
})
