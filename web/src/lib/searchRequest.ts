// The phone's Search button (fork: three-tabs): Search left the tab bar for the top
// bar, which both the shell's bar and a screen's own bar (PhonePageHeader) draw. The
// Shell registers the command palette's opener here; either bar asks for it.
import { resettable } from './moduleState'

let opener: (() => void) | null = null
resettable('searchRequest', () => { opener = null })

/** The Shell's way to open Search; returns the unregister function. */
export function onSearchRequest(fn: () => void): () => void {
  opener = fn
  return () => { if (opener === fn) opener = null }
}

/** Opens Search; false when no Shell is mounted to open it. */
export function requestSearch(): boolean {
  if (!opener) return false
  opener()
  return true
}
