# Proposal

## Why

The habit page puts today's tally under “Last 30 days”, away from the button that logs another glass. People should see their progress where they log it.

## What Changes

- Move the daily amount beside today's log action, keeping the goal and optional unit.
- Keep period targets in their existing place. Other habits, calendar entries and logging behavior stay unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: Identify how much of today's amount goal is done beside the habit page's log action.

## Impact

Only the web habit detail page and its tests and documentation change. No new dependency, API or op. This refines shipped habit targets rather than advancing an open roadmap item.
