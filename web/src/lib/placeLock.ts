// A habit's placement reads the day's records, picks the next free key and writes it: two at once
// would both take the same key (PR 222 review). The whole step runs one at a time, across the tabs
// of this device (Web Locks), or within the tab where they are missing, like tallyLock.
import { db } from './db'
import { HLC_META, hlcSeed } from './hlc'
import { resettable } from './moduleState'

let tail: Promise<unknown> = Promise.resolve()
resettable('placeLock', () => { tail = Promise.resolve() })

export function withPlaceLock<T>(task: () => Promise<T>): Promise<T> {
  // Another tab may have written with a later clock: take up the newest stamp first.
  const fn = async () => {
    const stamp = (await db.meta.get(HLC_META))?.value
    if (typeof stamp === 'number') hlcSeed(stamp)
    return task()
  }
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (typeof locks?.request === 'function') return locks.request('opentodo-habit-place', fn) as Promise<T>
  const run = tail.then(fn, fn)
  tail = run.catch(() => undefined)
  return run
}
