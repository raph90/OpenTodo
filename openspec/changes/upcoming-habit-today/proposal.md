# Proposal

## Why

“Start with Today” lists habits due today as tasks. Reusing the project habit row lets people check in there without confusing today's mark with a future occurrence. This follows up on #48 in the fork; there is no new ROADMAP.md item.

## What Changes

- Use the shared habit row for open series due today in Upcoming when Habits and “Start with Today” are on.
- Keep separate dates, including earlier and future entries. Leave projections and records that match a filter alone intact.
- Do not change Today, Anytime, labels, filter screens, projects or the Upcoming preference.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `upcoming-start-with-today`: add a narrow exception to the ordinary Upcoming task row described by `habits`.

## Impact

Web lists on desktop and phone. No new dependencies, API changes, operation changes or environment variables.
