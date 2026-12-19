# Proposal

## Why

“This and following” creates a new task series but leaves the private activity link on the old one. Completing the new series no longer logs a serving.

## What Changes

- Carry the editor’s active task link to the new series without logging or changing the original link.
- Keep the copy in the split’s Undo step. Completing an occurrence then logs one usual serving.
- Extend the `series-split` item in `ROADMAP.md`. Exclude proposal previews, new assistant tools, habit splits and backfilling old splits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: Preserve private task links when a recurring task splits.

## Impact

Web and REST split writes and the assistant’s activity planner reuse existing private effects. No new route, dependency or schema change.
