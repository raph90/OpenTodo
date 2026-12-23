// Saving a project's dates reads the project, its parent and its sub-projects, checks the rule
// and writes: two saves at once (two tabs, a parent and its sub-project) would each pass against
// the other's old dates (project-dates, PR #159 review). The step runs one at a time, across this
// device's tabs (Web Locks), or within the tab where they are missing, as slotLock does.
import { db } from './db'
import { HLC_META, hlcSeed } from './hlc'
import { resettable } from './moduleState'

let tail: Promise<unknown> = Promise.resolve()
resettable('projectDatesLock', () => { tail = Promise.resolve() })

export function withProjectDatesLock<T>(task: () => Promise<T>): Promise<T> {
  // Take up the newest stamp another tab wrote before reading, so this write is stamped after it.
  const fn = async () => {
    const stamp = (await db.meta.get(HLC_META))?.value
    if (typeof stamp === 'number') hlcSeed(stamp)
    return task()
  }
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (typeof locks?.request === 'function') return locks.request('opentodo-project-dates', fn) as Promise<T>
  const run = tail.then(fn, fn)
  tail = run.catch(() => undefined)
  return run
}
