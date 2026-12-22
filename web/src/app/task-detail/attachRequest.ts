// "Attach" from outside the attachments row (OpenSpec change task-panel-facets, D4):
// the Add menu and the header menu ask the open task's row to choose files; the row
// listens while it is mounted. Nothing is attached without the person picking files.
import type { DetailScopeName } from './detailScope'

export type AttachKind = 'files' | 'link'
type Listener = (taskId: string, kind: AttachKind, scope: DetailScopeName) => void
const listeners = new Set<Listener>()

/** Asks the attachments row of `taskId` in `scope`'s detail to open its file chooser, or its link form. */
export function requestAttach(taskId: string, kind: AttachKind = 'files', scope: DetailScopeName = 'panel'): void {
  listeners.forEach((fn) => fn(taskId, kind, scope))
}

/** Listens for attach requests; returns the function that stops listening. */
export function onAttachRequest(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
