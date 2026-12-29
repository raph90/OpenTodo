## Why

A plan's percentages (the whole plan, a month, a week) are numbers only, and the Plan tab's tallies have none: the share kept does not read at a glance. A note written on a habit's day (Knee hurt) is only seen by opening the day, so the plan does not say why a check-in failed or was skipped.

## What Changes

- A small pie of the kept share stands before each plan percentage on a goal's plan (the plan, each month, each week) and before each tally on the Plan tab (the period, each goal, each week).
- A habit check-in's note shows under its title on a goal's plan and on the Plan tab, as plain text on one line.
- `ProgressRing` gains a `pie` form.

## Capabilities

### New Capabilities

### Modified Capabilities

- `goal-plans`: plan scores carry a pie; check-in rows show their note.

## Impact

- `web/src/ui/ProgressRing.tsx` and its story, `web/src/app/goals/GoalPlan.tsx`, `PlanTab.tsx`, `planCheckIn.tsx`, tests in `goalPlan.test.tsx`.
- No data, op or server change.
