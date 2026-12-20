# Proposal

## Why

With many activities, finding one to log on the Activities tab means scrolling through groups, on a phone especially. The owner needs to search for an activity and log it straight from the result (P1, task `a03d85fe-5dba-81df-8da2-8224ec06c150`).

## What Changes

- A **Search activities** field at the top of the Activities tab filters by name as you type, with the picker matching rules (accents and case ignored, exact, then word prefix, then fuzzy), best match first, without groups or day totals.
- Enter logs the usual serving of the top match, with Undo, and clears the field for the next one; each result keeps its **+**, long press and timer. Escape clears the search.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: search and log from the Activities tab.

## Impact

Web only: `ActivitiesTab.tsx`, `docs/activities.md`. No op, API or dependency changes.
