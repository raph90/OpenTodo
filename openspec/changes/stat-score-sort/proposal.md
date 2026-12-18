# Proposal

## Why

Comparing current scores on the Goals space’s Stats tab requires scanning every row. An optional score order makes the highest levels easy to find without losing composite membership.

## What Changes

- Offer score order beside the current default order.
- Keep composites first. Order the roots within each group and the members within each composite by current score, highest first.
- Keep the existing order for ties and put missing readings after numeric scores within each group.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: an optional display order for the Stats tab.

## Impact

Only the web Stats tab and its guide change. Score calculation, saved stat positions, chart ordering, sync, APIs and other views are out of scope. No separate `ROADMAP.md` item covers this fork request.
