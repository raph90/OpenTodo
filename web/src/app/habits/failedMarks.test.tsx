// @vitest-environment happy-dom
// A failed habit day's cross (fork: habit-failed D5), apart from a skip and a missed day.
import { describe, expect, it } from 'vitest'
import { render } from '../../ui/test-utils'
import { DayMark } from './DayMark'
import { linkOf, Thread } from './Thread'

describe('the cross of a failed day', () => {
  it('the thread draws a cross for a failed day, a dash for a skip, and no line through either side of the cross', async () => {
    const r = await render(<Thread today="2026-12-15" days={[
      { date: '2026-12-13', state: 'done', today: false },
      { date: '2026-12-14', state: 'failed', today: false },
      { date: '2026-12-15', state: 'skipped', today: true },
    ]} />)
    expect(document.querySelectorAll('[data-mark="failed"] line')).toHaveLength(2)
    expect(document.querySelector('[data-mark="skipped"]')).not.toBeNull()
    expect(linkOf('done', 'failed')).toBeNull()
    expect(linkOf('failed', 'done')).toBeNull()
    await r.unmount()
  })

  it('a card\'s mark is a cross in the danger tone', async () => {
    const r = await render(<DayMark state="failed" later={false} size="lg" />)
    const mark = document.querySelector<HTMLElement>('[data-ring="failed"]')!
    expect(mark.className).toContain('border-danger')
    expect(mark.querySelector('svg')).not.toBeNull()
    await r.unmount()
  })
})

describe('a failed day over an amount (habit-failed)', () => {
  it('shows the cross, not a partial ring, when part of the amount was logged', async () => {
    const r = await render(<DayMark state="failed" later={false} share={3 / 8} />)
    expect(document.querySelector('[data-ring="failed"]')).not.toBeNull()
    expect(document.querySelector('[data-ring="partial"]')).toBeNull()
    await r.unmount()
  })
})
