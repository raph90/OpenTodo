// @vitest-environment happy-dom
// The habit mark's fill sweeps to its new share (fork: habit-fill-sweep): the share is the
// registered `--share` angle, so the browser can transition it; the strip ring transitions its dash.
import { describe, expect, it } from 'vitest'
import { render } from '../../ui/test-utils'
import type { DayState } from '../../lib/habits'
import { DayMark } from './DayMark'
import { DayStrip } from './DayStrip'

const mark = (state: DayState, share?: number, later = false) => <DayMark state={state} later={later} share={share} />
const ring = () => document.querySelector<HTMLElement>('[data-ring]')!

describe('DayMark sweep', () => {
  it('a partial mark exposes its share as --share in degrees, which its gradient reads', async () => {
    const r = await render(mark('partial', 3 / 8))
    expect(ring().getAttribute('data-ring')).toBe('partial')
    expect(ring().style.getPropertyValue('--share')).toBe('135deg')
    expect(ring().style.backgroundImage).toContain('var(--share)')
    await r.unmount()
  })

  it('a done mark given a share keeps a full turn under the tick; one without has none', async () => {
    const r = await render(mark('done', 0.5))
    expect(ring().getAttribute('data-ring')).toBe('done')
    expect(ring().style.getPropertyValue('--share')).toBe('360deg')
    expect(ring().querySelector('svg')).not.toBeNull()
    await r.unmount()
    const plain = await render(mark('done'))
    expect(ring().style.getPropertyValue('--share')).toBe('')
    await plain.unmount()
  })

  it('the same element goes from partial to done, so the transition runs', async () => {
    const r = await render(mark('partial', 7 / 8))
    const el = ring()
    await r.rerender(mark('done', 1))
    expect(ring()).toBe(el)
    expect(el.getAttribute('data-ring')).toBe('done')
    expect(el.style.getPropertyValue('--share')).toBe('360deg')
    await r.unmount()
  })

  it('transitions --share', async () => {
    const r = await render(mark('partial', 0.25))
    expect(ring().className).toMatch(/transition-\[[^\]]*--share[^\]]*\]/)
    expect(ring().className).toContain('duration-(--duration-moment)')
    await r.unmount()
  })

  it('data-ring is unchanged for every state', async () => {
    const cases: [DayState, boolean, number | undefined, string][] = [
      ['done', false, undefined, 'done'], ['done', false, 0.5, 'done'], ['tiny', false, undefined, 'tiny'],
      ['skipped', false, undefined, 'skipped'], ['missed', false, undefined, 'missed'], ['rest', false, undefined, 'rest'],
      ['pending', false, undefined, 'due'], ['pending', true, undefined, 'later'], ['upcoming', true, undefined, 'later'],
      ['pending', false, 0.25, 'partial'], ['partial', false, 0.5, 'partial'],
    ]
    for (const [state, later, share, ringName] of cases) {
      const r = await render(mark(state, share, later))
      expect(ring().getAttribute('data-ring'), `${state}/${share}`).toBe(ringName)
      if (ringName !== 'partial' && !(state === 'done' && share !== undefined)) expect(ring().style.getPropertyValue('--share')).toBe('')
      await r.unmount()
    }
  })
})

describe('DayStrip sweep', () => {
  it('the share circle declares its stroke-dasharray transition', async () => {
    const days = ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11']
    const r = await render(<DayStrip days={days} chosen="2026-11-11" today="2026-11-11" progressOf={() => ({ kept: 1, due: 2 }) as never} onChoose={() => {}} />)
    const c = document.querySelector('[data-strip-share]')!
    expect(c.getAttribute('class')).toMatch(/transition-\[stroke-dasharray\]/)
    expect(c.getAttribute('class')).toContain('duration-(--duration-moment)')
    await r.unmount()
  })
})
