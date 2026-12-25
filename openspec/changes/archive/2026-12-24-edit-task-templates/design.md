## Context

The sidebar renders More as a desktop menu or a collapsible group. The saved template holds a versioned tree with parent indices.

## Decisions

Use the existing dialog action in both layouts. Keep project template import unchanged. Keep a draft in memory and provide Save and Cancel. Edit one step at a time with the same fields as the root. Preserve the saved calendar anchor and untouched properties. Write the name and tree together through mutateMany. Reject stale or deleted snapshots.

## Risks / Trade-offs

Removing a branch also removes its descendants from the draft. Cancel restores the original. Review on phone and desktop and test copying after editing offline.

## Migration Plan

Existing trees remain readable. No data migration.
