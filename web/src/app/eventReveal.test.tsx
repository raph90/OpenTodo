// @vitest-environment happy-dom
// An event Search opened shows its details on its day (calendar-event-search).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { revealedEvent } from '../lib/eventSearch'
import type { CalendarEvent } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { EventChip } from './CalendarEvents'

const ev: CalendarEvent = { id: 'e1', subscriptionId: 's1', uid: 'u', summary: 'Dentist', location: 'High St', start: { date: '2030-03-04' }, end: { date: '2030-03-05' }, allDay: true, free: false }

describe('revealing an event', () => {
  it('opens the details of the event Search chose, once, and leaves others closed', async () => {
    const r = await render(<><EventChip ev={ev} /><EventChip ev={{ ...ev, id: 'e2', summary: 'Gym' }} /></>)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await act(async () => { revealedEvent.set('e1') })
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'its details')
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('High St')
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(revealedEvent.get()).toBeNull()
    await r.unmount()
  })
})
