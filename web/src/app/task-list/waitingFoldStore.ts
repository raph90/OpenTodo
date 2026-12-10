// Collapse waiting steps (fork: hide-dependents): the page's choice and each group's open state,
// on this device only, in the collapsed-groups store (never synced).
import { useMemo } from 'react'
import type { DisplayScope } from '../../lib/listDisplay'
import type { ListGroup } from '../../lib/listGroups'
import type { FlowView } from '../../lib/useFlow'
import { foldWaiting } from '../../lib/waitingFold'
import { groupKey, setGroupCollapsed, useCollapsedGroups } from '../collapsedGroups'

const ON = 'fold-waiting'
const OPEN = 'fold-waiting-open'
const pageOf = (s: DisplayScope): string => ('id' in s ? `${s.kind}:${s.id}` : s.kind)
const same = (groups: ListGroup[]) => groups

/** Project, label and Inbox pages offer it; Today folds held tasks into Blocked already. */
export const foldOffered = (s: DisplayScope | null): s is DisplayScope => !!s && (s.kind === 'project' || s.kind === 'label' || s.kind === 'inbox')

export function setFoldWaiting(scope: DisplayScope, on: boolean): void {
  setGroupCollapsed(ON, pageOf(scope), on)
}

export function setWaitingOpen(key: string, open: boolean): void {
  setGroupCollapsed(OPEN, key, open)
}

/** Whether the page folds its waiting rows; undefined where it is not offered. */
export function useFoldWaitingOn(scope: DisplayScope | null): boolean | undefined {
  const set = useCollapsedGroups()
  return foldOffered(scope) ? set.has(groupKey(ON, pageOf(scope))) : undefined
}

/** The list's groups folded as the page chooses; the groups themselves while it is off (or `off`: a board, the timeline). */
export function useWaitingFold(scope: DisplayScope | null, flow: FlowView, blocked: { has(id: string): boolean }, off: boolean): (groups: ListGroup[]) => ListGroup[] {
  const set = useCollapsedGroups()
  const page = foldOffered(scope) ? pageOf(scope) : null
  const on = !off && !!page && set.has(groupKey(ON, page))
  return useMemo(() => (on && page ? (groups: ListGroup[]) => foldWaiting(groups, {
    waits: (id) => flow.state.waits(id), blocked: (id) => blocked.has(id), open: (key) => set.has(groupKey(OPEN, key)), page,
  }) : same), [on, page, flow, blocked, set])
}
