# Design

## Context

`GoalForm` compares submitted fields to an opening draft, not raw storage. The
router holds a resolved tab for `/goals`, but some consumers compare only paths.
See proposal.md for why both distinctions matter.

## Goals / Non-Goals

Keep the existing URLs and field-level writes. Do not introduce another history
stack or a second source of goal data.

## Decisions

1. Use `PageHeader`'s leading slot for the icon instead of composing the title.
   This preserves the standard phone heading, including its sticky copy.
2. Keep the draft comparison rather than resubmitting every stored field. Include the
   submitted unit when leaving a measure for another Average source. Use today only
   for creation so an undated edit can distinguish blank from today.
3. Freeze the resolved list in history, including direct and trailing-slash visits.
   Preserve state across overlay markers and query cleanup. Capture the resolved route
   before Focus, not just its address. Read storage on new visits except after a failed
   write. Do not change a visible list in response to another window.
4. Use explicit routes ahead of entry defaults. Limit reselect suppression to deliberate
   selections and save only after the leave guard accepts. Check the active goal again
   after deletion rather than navigating unconditionally.
5. Use the resolved list's existing canonical path for shell navigation event identity
   without rewriting browser URLs. This lets the iPhone stack distinguish visits
   without a new bridge field. Keep launch matching tied to the browser route.
6. Cancel stale transitions even on a change at the same path. Scope creation state
   to each list rather than remounting the entire page and losing keyboard focus.
   Distinguish page selections from sidebar navigation and drawer dismissal so only
   one focus target wins after the next frame.

No schema, op, dependency or migration changes. Reuse existing controls without a new
layout. No added chrome, properties, destinations, scroll regions or shortcuts; the
respective limits remain two, seven, six and three for the first four.

## Risks / Trade-offs

- A delayed drawer cleanup could reclaim focus → test both dismissal and navigation after frames settle.
- A shared path could hide a real transition → test browser history and bridge events separately.
- Simulated events cannot verify iPhone gesture rendering → record device validation separately.
