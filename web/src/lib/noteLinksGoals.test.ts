import { expect, it } from 'vitest'
import { hrefOf, refOf, resolvePlan } from './noteLinks'
import type { Goal, Measure, Stat } from './types'

// Links to goals, stats, measures and activities (OpenSpec change note-links-goals).
it('reads the new addresses, and nothing else', () => {
  expect(refOf('?goal=g-1')).toEqual({ kind: 'goal', id: 'g-1' })
  expect(refOf('?stat=s1')).toEqual({ kind: 'stat', id: 's1' })
  expect(refOf('?measure=m1')).toEqual({ kind: 'measure', id: 'm1' })
  expect(refOf('?activity=a1')).toEqual({ kind: 'activity', id: 'a1' })
  expect(refOf('?habit=h1')).toBeNull()
  expect(hrefOf('stat', 's1')).toBe('?stat=s1')
})

it('a goal, stat or measure reads its current title; a deleted one is unreachable', () => {
  const rows = {
    goals: [{ id: 'g1', title: 'Half marathon', deleted_at: null } as unknown as Goal],
    stats: [{ id: 's1', title: 'Fitness', deleted_at: 5 } as unknown as Stat],
    measures: [{ id: 'm1', title: 'Weight', deleted_at: null } as unknown as Measure],
  }
  expect(resolvePlan(rows, 'goal', 'g1')?.title).toBe('Half marathon')
  expect(resolvePlan(rows, 'measure', 'm1')?.title).toBe('Weight')
  expect(resolvePlan(rows, 'stat', 's1')).toBeNull()
  expect(resolvePlan(rows, 'goal', 'nope')).toBeNull()
})
