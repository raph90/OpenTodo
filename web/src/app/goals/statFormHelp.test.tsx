// @vitest-environment happy-dom
// The stat form explains its fields (OpenSpec change stat-form-help).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { closeHelp, useHelpRequest } from '../../lib/helpRequest'
import { createMeasure } from '../../lib/measureActions'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { HelpPanel } from '../help/HelpPanel'
import { StatForm } from './StatForm'

beforeEach(async () => { await db.delete(); await db.open() })

const hints = () => [...document.querySelectorAll<HTMLElement>('[data-field-hint]')].map((b) => b.getAttribute('aria-label') ?? '')

it('a new effort stat explains its kind, resting level, how long effort lasts and its bands', async () => {
  const r = await render(<StatForm onClose={() => {}} />)
  const h = hints()
  expect(h).toHaveLength(4)
  expect(h.some((x) => x.startsWith('Effort adds up points'))).toBe(true)
  expect(h.some((x) => x.startsWith('The score with no effort'))).toBe(true)
  expect(h.some((x) => x.startsWith('How long points take to fade'))).toBe(true)
  expect(h.some((x) => x.includes('Very bad'))).toBe(true)
  // On touch the hint's text takes a full row under the legend, so the legend wraps.
  expect(document.querySelector('fieldset > legend')!.classList.contains('flex-wrap')).toBe(true)
  await r.unmount()
})

it('a measured stat explains its measure, zero, hundred, floor and fade', async () => {
  const m = await createMeasure({ title: 'Weight', unit: 'kg', kind: 'read', direction: 'down', format: 'number', places: 1 })
  const r = await render(<StatForm onClose={() => {}} sources={{ measures: [(await db.table('measures').get(m))!], tasks: [], labels: [], projects: [], stats: [], goals: [] } as never} />)
  await click([...document.querySelectorAll<HTMLElement>('button, [role="radio"]')].find((b) => b.textContent === 'Measured')!)
  const select = document.querySelector<HTMLSelectElement>('[data-stat-measure]')!
  select.value = m
  select.dispatchEvent(new Event('change', { bubbles: true }))
  await waitFor(() => !!document.querySelector('[data-stat-zero]'), 'the range fields')
  const h = hints()
  for (const start of ['What the score reads', 'The reading that scores 0', 'The reading that scores 100', 'Where the estimate fades to', 'How fast the estimate falls']) {
    expect(h.some((x) => x.startsWith(start)), start).toBe(true)
  }
  await r.unmount()
})

it('Help opens the Stats guide beside the form, and the draft survives it', async () => {
  // The Shell's help slot: it renders HelpPanel for a help request.
  function HelpSlot() {
    const req = useHelpRequest()
    return req ? <HelpPanel key={req.screen} screen={req.screen} trigger={req.trigger} onClose={closeHelp} /> : null
  }
  const onClose = vi.fn()
  const r = await render(<><HelpSlot /><StatForm onClose={onClose} /></>)
  const name = () => document.querySelector<HTMLInputElement>('[data-stat-title]')!
  await type(name(), 'Nutrition')
  await click(document.querySelector<HTMLElement>('[data-help-screen="goals/stats"]')!)
  await waitFor(() => !!document.querySelector('[data-help-panel]')?.textContent?.includes('Stats'), 'the Stats guide shown')
  await act(async () => { closeHelp() })
  await waitFor(() => !document.querySelector('[data-help-panel]'), 'the guide closed')
  expect(onClose).not.toHaveBeenCalled()
  expect(document.querySelector('[data-stat-form]')).not.toBeNull()
  expect(name().value).toBe('Nutrition')
  await r.unmount()
})
