// Which habits were settled here (fork: habits-synced-settle).
import { beforeEach, describe, expect, it } from 'vitest'
import { resetModuleState } from './moduleState'
import { settledHere, touchMark, touchedSince } from './habitTouched'

beforeEach(() => resetModuleState())

describe('settledHere', () => {
  it('marks a habit whose write made an entry', async () => {
    const mark = touchMark()
    await settledHere('read', async () => ({ entry: { id: 'e1' } }))
    expect(touchedSince('read', mark)).toBe(true)
  })
  it('takes the mark back when the write changed nothing or failed', async () => {
    const mark = touchMark()
    await settledHere('read', async () => null)
    expect(touchedSince('read', mark)).toBe(false)
    await expect(settledHere('walk', async () => { throw new Error('offline quota') })).rejects.toThrow()
    expect(touchedSince('walk', mark)).toBe(false)
  })
  it('keeps an earlier mark when a later write changes nothing', async () => {
    const mark = touchMark()
    await settledHere('read', async () => ({ entry: {} }))
    await settledHere('read', async () => null)
    expect(touchedSince('read', mark)).toBe(true)
  })
})
