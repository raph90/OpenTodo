# Proposal

## Why

The owner asked for two changes to a goal's plan (2026-12-22): the progress chart always above the plan, and month sections above the weeks when a goal spans more than a month. A long plan is a flat run of numbered weeks with nothing to say where a month starts.

## What Changes

- The goal page shows the chart, then the plan (it was plan, then chart: goal-plans D7).
- A heading per month over the weeks that start in it, with the month's kept of counted and score, once the plan's weeks start in more than one month.
- Project deadlines in the plan, the third part of the request, wait for project dates.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goal-plans`: "Goal plan" places the plan under the chart and adds month headings.

## Impact

Web only: `goals/GoalPage.tsx`, `goals/GoalPlan.tsx`, tests in `goals/goalPlan.test.tsx`. No op, API or dependency changes.
