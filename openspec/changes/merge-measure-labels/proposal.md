# Proposal

## Why

Merging “Fitness” into “Sport” leaves measures pointing to a deleted label. Those measures lose their category even though tasks move to “Sport”.

## What Changes

- Move measures to the destination label without duplicating it or dropping other labels.
- Undo the whole merge in one step.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `measures`: Keep measure categories through label merges and Undo.

## Impact

Only the web label merge planner and its tests need code changes. Plain deletion, other entities, the confirmation dialog, APIs and the sync format stay unchanged. This fixes a fork bug from #97, not a separate `ROADMAP.md` item.
