// A log reads the day's tally, plans the new count and writes it with its Undo
// entry: two logs at once would both read N and write N + 1 (PR #78 review).
// The whole step runs one at a time, across the tabs sharing this device's tally
// (Web Locks), or within the tab where they are missing.
import { resettable } from './moduleState'

let tail: Promise<unknown> = Promise.resolve()
resettable('tallyLock', () => { tail = Promise.resolve() })

export function withTallyLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (typeof locks?.request === 'function') return locks.request('opentodo-tally', fn) as Promise<T>
  const run = tail.then(fn, fn)
  tail = run.catch(() => undefined)
  return run
}
