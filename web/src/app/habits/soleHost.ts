// A dialog host mounted by several surfaces at once (a project list's habit rows and the task
// panel's habit history, say) draws its dialog once: the first host mounted owns it.
import { useEffect, useId } from 'react'
import { createStore } from '../../lib/store'

const owners = createStore<Readonly<Record<string, readonly string[]>>>('soleHostOwners', {})

export function useSoleHost(kind: string): boolean {
  const id = useId()
  useEffect(() => {
    owners.update((o) => ({ ...o, [kind]: [...(o[kind] ?? []), id] }))
    return () => owners.update((o) => ({ ...o, [kind]: (o[kind] ?? []).filter((x) => x !== id) }))
  }, [kind, id])
  return owners.use()[kind]?.[0] === id
}
