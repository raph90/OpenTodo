// @vitest-environment happy-dom
// fork: three-tabs. The phone's top bars open Search through the opener the Shell registers.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestSearch, useSearchOpener } from './searchRequest'

let root: ReturnType<typeof createRoot> | null = null
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = '' })

function Host({ open, seen }: { open: () => void; seen: (fn: () => void) => void }) {
  seen(useSearchOpener(open))
  return null
}

function mount(open: () => void, seen: (fn: () => void) => void = () => {}) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  root = createRoot(el)
  act(() => root!.render(<Host open={open} seen={seen} />))
}

describe('useSearchOpener', () => {
  it('returns the opener and opens it on a request while mounted', () => {
    const open = vi.fn()
    let returned: (() => void) | null = null
    mount(open, (fn) => { returned = fn })
    expect(returned).toBe(open)
    expect(requestSearch()).toBe(true)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('stops opening once the Shell unmounts', () => {
    const open = vi.fn()
    mount(open)
    act(() => root!.unmount()); root = null
    expect(requestSearch()).toBe(false)
    expect(open).not.toHaveBeenCalled()
  })
})
