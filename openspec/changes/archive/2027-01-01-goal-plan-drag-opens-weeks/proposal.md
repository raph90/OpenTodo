## Why

A month's or a quarter's "From this time sector" task, and a monthly habit's circle, sit under the month's heading, while the plan opens only the current week. Its other weeks are folded, so there was no day to drag the task or circle onto; only the row's menu could move it.

## What Changes

- While a sector task or an empty circle is dragged, the folded weeks of its period open, on the goal page and on the Plan tab; when it ends they fold back, except the week it was dropped in.
- A sector task's Move to… lists the days of its own period.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: dragging a sector task or a circle opens its period's weeks.

## Impact

`web/src/app/goals/planLinked.tsx`, `GoalPlan.tsx`, `PlanTab.tsx`, a test in `goalPlanLinked.test.tsx`.
