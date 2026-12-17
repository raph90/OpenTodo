## Context

The release stores a weight on the child goal. The fork already supports per-parent links. Measure entries may be shared or generated rather than owned by the goal that displays them.

## Goals / Non-Goals

Keep existing relationship weights, entry identities and offline behavior. Do not migrate all goals, copy shared readings or add a new sync field.

## Decisions

- Read and edit only the relationship's weight. Retain the additive upstream field for sync compatibility without using it to initialize new relationships.
- Keep an editor snapshot for goal-owned manual entries. Escape cancels unless composing text. Compare submitted fields against the snapshot, not against fresh data from another device. Shared entries point to their source.
- Extend the existing amount dialog with optional fields, not another prompt. Recheck eligible fields immediately before saving. Build tally changes and reading changes under the tally lock and apply them as one undoable op batch. Keep drafts local to the form. Use a stable submission identity to prevent duplicates.
- Preserve the fork's overdue planner for unscheduled days. No changes to daily ratings or Stats calculations.
- Use existing form and inline edit controls. No extra list chrome, task properties, sidebar destinations, scroll regions or global shortcuts. No dependency or expected image-size change.

## Risks / Trade-offs

- A stale link could expose a private reading. Recheck eligibility rather than trusting submitted fields.
- Saving in two batches could leave a partial check-in. Validate every field first and make one batch.
- A child may retain its legacy weight after moving. Leave it intact for compatibility, but never let it affect the new parent.
