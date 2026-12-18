# Proposal

## Why

People can log how far they run but cannot time the run from Activities. They should not need a second task for the timer.

## What Changes

- Offer Start and Stop beside each activity without changing tap-to-log.
- Show the existing time controls and entry history on the activity page.
- Open the activity from the running indicator and keep tracked time separate from amounts.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: make timing available from the list and detail page.
- `time-tracking`: treat an activity as a target of the shared timer.

## Impact

This extends the existing time tracking work in ROADMAP.md for the web app. No new dependency, schema or API. Automatic amounts, habit check-ins, completion links and native clients are out of scope.
