// @vitest-environment happy-dom
// An event Search opened shows its details on its day (calendar-event-search).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { revealedEvent } from '../lib/eventSearch'
import type { CalendarEvent } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { EventChip } from './CalendarEvents'
import { navigate } from './router'

const ev: CalendarEvent = { id: 'e1', subscriptionId: 's1', uid: 'u', summary: 'Dentist', location: 'High St', start: { date: '2030-03-04' }, end: { date: '2030-03-05' }, allDay: true, free: false }

const onDay = (id: string, date = '2030-03-04') => ({ id, date })

describe('revealing an event', () => {
  beforeEach(async () => { await act(async () => { navigate({ view: 'day', date: '2030-03-04' }) }) })

  it('opens the details of the event Search chose, once, and leaves others closed', async () => {
    const r = await render(<><EventChip ev={ev} /><EventChip ev={{ ...ev, id: 'e2', summary: 'Gym' }} /></>)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'its details')
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('High St')
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(revealedEvent.get()).toBeNull()
    await r.unmount()
  })

  it('opens one dialog for a multi-day event drawn on two days', async () => {
    const r = await render(<><EventChip ev={ev} /><EventChip ev={ev} /></>)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'its details')
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    await r.unmount()
  })

  it('opens the details in a dialog when no block of the event is drawn', async () => {
    const { RevealedEventFallback } = await import('./CalendarEvents')
    const sub = { id: 's1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: 0 }
    const r = await render(<RevealedEventFallback events={[ev]} subMap={new Map([['s1', sub]])} />)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => !!document.querySelector('[data-revealed-event]'), 'its details')
    expect(document.querySelector('[data-revealed-event]')!.textContent).toContain('High St')
    expect(revealedEvent.get()).toBeNull()
    await r.unmount()
  })

  it('waits for the chosen day: a block on the screen being left leaves the request', async () => {
    await act(async () => { navigate({ view: 'today' }) })
    const r = await render(<EventChip ev={ev} />)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(revealedEvent.get()).toEqual(onDay('e1'))
    await act(async () => { navigate({ view: 'day', date: '2030-03-04' }) })
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'its details on its day')
    await r.unmount()
  })

  it('leaves a multi-day event to its chosen day, not a neighbouring day', async () => {
    const r = await render(<EventChip ev={ev} day="2030-03-03" />)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(revealedEvent.get()).toEqual(onDay('e1'))
    await act(async () => { revealedEvent.set(null) })
    await r.unmount()
  })

  it('starts the fallback editor from the second event Search opens', async () => {
    const { RevealedEventFallback } = await import('./CalendarEvents')
    const editable = { ...ev, access: { update: true } } as CalendarEvent
    const other = { ...editable, id: 'e2', summary: 'Gym' }
    const r = await render(<RevealedEventFallback events={[editable, other]} subMap={new Map()} />)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => !!document.querySelector('[data-event-edit] input'), 'the editor')
    expect((document.querySelector('[data-event-edit] input') as HTMLInputElement).value).toBe('Dentist')
    await act(async () => { revealedEvent.set(onDay('e2')) })
    await waitFor(() => (document.querySelector('[data-event-edit] input') as HTMLInputElement | null)?.value === 'Gym', 'the second event in the editor')
    await r.unmount()
  })

  it('closes a drawn event’s details when Search opens another drawn event (PR 207 review)', async () => {
    const drawn = { ...ev, id: 'e2', summary: 'Gym', location: 'Leisure centre' }
    const r = await render(<><EventChip ev={ev} /><EventChip ev={drawn} /></>)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => document.querySelector('[role="dialog"]')?.textContent?.includes('High St') === true, 'the first details')
    await act(async () => { revealedEvent.set(onDay('e2')) })
    await waitFor(() => document.querySelectorAll('[role="dialog"]').length === 1 && document.querySelector('[role="dialog"]')!.textContent!.includes('Leisure centre'), 'only the second details')
    await r.unmount()
  })

  it('closes a multi-day event’s details on one day when Search opens it on another (PR 207 review)', async () => {
    const long = { ...ev, end: { date: '2030-03-06' } }
    await act(async () => { navigate({ view: 'day', date: '2030-03-05' }) })
    const r = await render(<><EventChip ev={long} day="2030-03-04" /><EventChip ev={long} day="2030-03-05" /></>)
    await act(async () => { revealedEvent.set(onDay('e1', '2030-03-05')) })
    await waitFor(() => document.querySelectorAll('[role="dialog"]').length === 1, 'the 5 March details')
    await act(async () => { navigate({ view: 'day', date: '2030-03-04' }) })
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => revealedEvent.get() === null, 'the 4 March block to take it')
    await waitFor(() => document.querySelectorAll('[role="dialog"]').length === 1, 'only the 4 March details')
    await r.unmount()
  })

  it('closes a drawn event’s details when Search opens one only the fallback shows (PR 207 review)', async () => {
    const { RevealedEventFallback } = await import('./CalendarEvents')
    const hidden = { ...ev, id: 'e3', summary: 'Overflowed', location: 'Back room' }
    const r = await render(<><RevealedEventFallback events={[ev, hidden]} subMap={new Map()} /><EventChip ev={ev} /></>)
    await act(async () => { revealedEvent.set(onDay('e1')) })
    await waitFor(() => document.querySelector('[role="dialog"]')?.textContent?.includes('High St') === true, 'the drawn details')
    await act(async () => { revealedEvent.set(onDay('e3')) })
    await waitFor(() => !!document.querySelector('[data-revealed-event]') && document.querySelectorAll('[role="dialog"]').length === 1, 'only the fallback')
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Back room')
    await r.unmount()
  })

  it('closes the fallback dialog when the view changes without a new reveal (PR 207 review)', async () => {
    const { RevealedEventFallback } = await import('./CalendarEvents')
    const hidden = { ...ev, id: 'e3', summary: 'Overflowed', location: 'Back room' }
    const r = await render(<RevealedEventFallback events={[hidden]} subMap={new Map()} />)
    await act(async () => { revealedEvent.set(onDay('e3')) })
    await waitFor(() => !!document.querySelector('[data-revealed-event]'), 'the fallback')
    await act(async () => { navigate({ view: 'week', date: '2030-03-04' }) })
    await waitFor(() => !document.querySelector('[data-revealed-event]'), 'the fallback closed')
    // Back on the same Day, it stays closed: nothing asked for it again.
    await act(async () => { navigate({ view: 'day', date: '2030-03-04' }) })
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(null))) })
    expect(document.querySelector('[data-revealed-event]')).toBeNull()
    await r.unmount()
  })

  it('closes the fallback dialog when Search then opens an event drawn on the day', async () => {
    const { RevealedEventFallback } = await import('./CalendarEvents')
    const hidden = { ...ev, id: 'e3', summary: 'Overflowed', location: 'Back room' }
    const drawn = { ...ev, id: 'e2', summary: 'Gym', location: 'Leisure centre' }
    const r = await render(<><RevealedEventFallback events={[hidden, drawn]} subMap={new Map()} /><EventChip ev={drawn} day="2030-03-04" /></>)
    await act(async () => { revealedEvent.set(onDay('e3')) })
    await waitFor(() => !!document.querySelector('[data-revealed-event]'), 'the fallback')
    await act(async () => { revealedEvent.set(onDay('e2')) })
    await waitFor(() => !document.querySelector('[data-revealed-event]') && document.querySelectorAll('[role="dialog"]').length === 1, 'only the drawn event’s details')
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Leisure centre')
    await r.unmount()
  })
})
