# Proposal

## Why

A generated serving can outlive its source or check in the wrong day. An assistant follow-up can lose the date needed to undo a later edit. This supports the “You approve every change” principle in ROADMAP.md; no new roadmap item is proposed.

## What Changes

- Match REST occurrence actions and checklist resets to their actual completion dates.
- Check in overdue habits on the date of the activity.
- Plan against earlier draft edits and retain generated dates through follow-ups.
- Reconcile shared progress after corrections, unlinking and Undo.
- Preserve the source of generated servings moved in Activity History.
- Verify that direct and generated edits to one item use one proposal slot.

New screens, changes to the proposal limit and backfilling historical links are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: preserve the identity and date of linked completions through edits and sync.
- `in-app-assistant`: retain draft state and generated dates; enforce the existing limit by distinct item.

## Impact

The REST handlers, Go habit planners, assistant draft handling and local activity history need coverage. Keep the existing routes and op format. No new dependencies or environment variables.
