## Why

Planning a habit, an activity or a task on a goal's plan works one day at a time. Planning a run of days, a week or a month means repeating the same pick many times.

## What Changes

- Days, weeks and months on a goal's plan get tick boxes. A week or month ticks its days from today on, and Shift ticks a run of days.
- While days are ticked, a bar offers **Plan…** and **Clear**. The chosen item is planned on every ticked day as one undoable batch, skipping days that already have it.
- Dropping or picking onto a ticked day plans onto all the ticked days.
- A task goes on the first day, with a copy on each of the others.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: planning on several days.

## Impact

Web only: `lib/goalPlanActions.ts` (`planOnDays`), the new `app/goals/planSelection.tsx`, and `app/goals/GoalPlan.tsx`. No new fields. Copies of a task are ordinary new tasks.
