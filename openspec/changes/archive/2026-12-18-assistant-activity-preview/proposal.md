# Proposal

## Why

The device assistant proposes task changes without their linked activity logs. Reviewed batches also lose track of which completions share a habit check-in. This breaks the “You approve every change” promise in `ROADMAP.md`.

## What Changes

- Show generated servings, retractions and linked habit changes before confirmation.
- Apply the reviewed changes once, regardless of which assistant planned them.
- Restore prior habit progress only when Undo removes the last contributing serving. Support Redo in either order.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `in-app-assistant`: specify review and reversal of linked task effects.

## Impact

The web device planner and local Undo history change. Task splitting, server planning, op formats, dependencies and configuration stay out of scope.
