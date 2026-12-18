# Proposal

## Why

The four-week chart makes it hard to spot longer patterns. Show the amounts logged for one activity across a month and a year, as square days like those on a habit's page.

## What Changes

- Add month and year maps to the activity page without replacing its chart or editable history.
- Shade days by amount, leave empty days neutral and expose dates and amounts without relying on colour.
- Exclude timers, streaks and changes to logging. This fork request has no matching item in `ROADMAP.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: display daily amounts across a month and a year.

## Impact

The web activity page and Activities guide change. The maps read existing totals. No new API, dependency or data format is needed.
