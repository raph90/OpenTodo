// @vitest-environment happy-dom
// The stat form explains its fields (OpenSpec change stat-form-help).
import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { useHelpRequest } from '../../lib/helpRequest'
import { createMeasure } from '../../lib/measureActions'
import { click, render, waitFor } from '../../ui/test-utils'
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

it('Help opens the Stats guide beside the form', async () => {
  let asked: string | undefined
  function Probe() { asked = useHelpRequest()?.screen; return null }
  const r = await render(<><Probe /><StatForm onClose={() => {}} /></>)
  await click(document.querySelector<HTMLElement>('[data-help-screen="goals/stats"]')!)
  await waitFor(() => asked === 'goals/stats', 'the Stats guide asked for')
  expect(document.querySelector('[data-stat-form]')).not.toBeNull()
  await r.unmount()
})
