// Late fields an older app cached sealed are read with the key on opening, offline too, and after
// unlocking, whatever the server job's coverage says (fork: slot-dialog). The job's module loads lazily.
import { useEffect } from 'react'

export function useLateFieldRepair(ready: boolean): void {
  useEffect(() => {
    if (!ready) return
    let stop: (() => void) | undefined, gone = false
    void import('../lib/e2eeSync').then((m) => { if (!gone) stop = m.repairLateFieldsWhenUnlocked() })
    return () => { gone = true; stop?.() }
  }, [ready])
}
