// @vitest-environment happy-dom
// A link to a goal, stat, measure or activity opens its page (OpenSpec change note-links-goals).
import { expect, it } from 'vitest'
import { click, render } from '../ui/test-utils'
import { RefChip } from './RefChip'

it.each([
  ['goal', 'g1', '/goals/g1'],
  ['stat', 's1', '/goals/stats/s1'],
  ['measure', 'm1', '/goals/measures/m1'],
  ['activity', 'a1', '/habits/activities/a1'],
] as const)('a %s link opens its page', async (kind, id, path) => {
  const r = await render(<RefChip kind={kind} id={id} title="Target" label="Target" />)
  const a = r.container.querySelector<HTMLAnchorElement>(`a[data-ref="${kind}"]`)!
  expect(a.getAttribute('href')).toBe(`?${kind}=${id}`)
  await click(a)
  expect(location.pathname).toBe(path)
  await r.unmount()
})

it('a deleted target reads muted and is not a link', async () => {
  const r = await render(<RefChip kind="stat" id="s1" title={null} label="Fitness" />)
  expect(r.container.querySelector('a')).toBeNull()
  expect(r.container.querySelector('[data-ref-state="muted"]')?.textContent).toBe('Fitness')
  await r.unmount()
})
