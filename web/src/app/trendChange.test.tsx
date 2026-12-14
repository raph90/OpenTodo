// @vitest-environment happy-dom
// Change over time (fork: habit-goal-trends): a green up arrow, a red down arrow, nothing without a comparison.
import { describe, expect, it } from 'vitest'
import { render } from '../ui/test-utils'
import { TrendChange, TrendPair } from './TrendChange'

const q = () => document.querySelector<HTMLElement>('[data-trend]')

describe('a change over time', () => {
  it('rises green, falls red, and names the whole change', async () => {
    let r = await render(<TrendChange trend={{ now: 0.8, prev: 0.45, delta: 0.35 }} span="week" />)
    expect(q()!.dataset.trend).toBe('up')
    expect(q()!.className).toContain('text-success')
    expect(q()!.textContent).toContain('35%')
    expect(q()!.querySelector('.sr-only')!.textContent).toBe('Up 35 points on last week')
    await r.unmount()
    r = await render(<TrendChange trend={{ now: 0.5, prev: 0.7, delta: -0.2 }} span="month" label />)
    expect(q()!.dataset.trend).toBe('down')
    expect(q()!.className).toContain('text-danger')
    expect(q()!.textContent).toContain('on last month')
    await r.unmount()
  })
  it('draws nothing with nothing to compare, and a pair with neither draws nothing', async () => {
    const none = { now: 1, prev: null, delta: null }
    const r = await render(<div><TrendChange trend={none} span="week" /><TrendPair trends={{ week: none, month: none }} /></div>)
    expect(q()).toBeNull()
    expect(document.querySelector('[data-trends]')).toBeNull()
    await r.unmount()
  })
})
