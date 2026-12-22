# Proposal

## Why

Comparing current scores on the Goals space’s Stats tab requires scanning every row. An optional score order makes the highest levels easy to find without losing composite membership.

## What Changes

- Offer score order beside the current default order.
- Order the roots strictly by current score, highest first, a composite among the rest (the owner, 2026-12-22: composites first read 60, 30, 71, 30), and the members within each composite by current score.
- Keep the existing order for ties and put missing readings after numeric scores.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: an optional display order for the Stats tab.

## Impact

Only the web Stats tab and its guide change. Score calculation, saved stat positions, chart ordering, sync, APIs and other views are out of scope. No separate `ROADMAP.md` item covers this fork request.
