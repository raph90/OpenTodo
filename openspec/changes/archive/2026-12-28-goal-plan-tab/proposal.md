# Proposal

## Why

A goal's plan lives on that goal's page, so seeing what every goal asks of today, this week or this month means opening each goal in turn. The owner wants one place to do the planned items and check how each plan is being kept.

## What Changes

- Add a Plan tab to the Goals space, after Measures, at `/goals/plan`.
- Show the planned items of every goal for a day, a week or a month, with ‹ › to step between periods and Today to return.
- Group them by goal (each goal's score, kept and to go) or by day (each item naming its goals), remembered on the device.
- Tick items as on a goal's plan, and move a missed item to today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goal-plans`: a Plan tab across goals.

## Impact

Web app only: a new tab in the Goals space, built from the tasks and check-ins already on the device with the existing plan rules in `web/src/lib/goalPlan.ts`. No server, API, op schema or storage change. The Goals guide gains a section. No ROADMAP.md item applies.
