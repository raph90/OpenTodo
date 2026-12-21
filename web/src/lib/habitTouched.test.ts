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
  it('two overlapping writes that change nothing leave no mark, whatever order they end in', async () => {
    const mark = touchMark()
    const ends: (() => void)[] = []
    const write = () => new Promise<null>((done) => ends.push(() => done(null)))
    const a = settledHere('read', write), b = settledHere('read', write)
    expect(touchedSince('read', mark)).toBe(true) // marked while running
    ends[0](); await a
    ends[1](); await b
    expect(touchedSince('read', mark)).toBe(false)
    const c = settledHere('walk', write), d = settledHere('walk', write)
    ends[3](); await d
    ends[2](); await c
    expect(touchedSince('walk', mark)).toBe(false)
  })
  it('one landed and one failed overlapping write keep the mark', async () => {
    const mark = touchMark()
    let fail!: (e: Error) => void
    const failing = settledHere('read', () => new Promise<null>((_, no) => { fail = no }))
    await settledHere('read', async () => ({ entry: {} }))
    fail(new Error('quota'))
    await expect(failing).rejects.toThrow()
    expect(touchedSince('read', mark)).toBe(true)
  })
})
