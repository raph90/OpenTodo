## Why

A habit or activity often serves more than one goal, but a planned item can be on one goal's plan only: planning it for a second goal moves it off the first. On Today and Upcoming nothing says which goal a planned item is for.

## What Changes

- A planned item can be on several goals' plans. `plan_goal_id` stays the first goal; an additive synced list `plan_goal_ids` holds the others. Planning for another goal adds it; removing from one plan keeps the item on the others; moving keeps every goal; each plan scores it.
- A planned row on Today and Upcoming shows a flag and its goals' names, comma separated.
- The assistant's task output includes `plan_goal_ids`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: planning items, moving and removing them, the plan score and the assistant's task output, for several goals.

## Impact

- Op schema: new task field `plan_goal_ids` (id list, default empty), additive. Older clients read and write `plan_goal_id` as before, and readers ignore `plan_goal_ids` while `plan_goal_id` is empty.
- REST and the OpenAPI description gain the field.
- Web: `lib/goalPlan.ts`, `lib/goalPlanActions.ts`, `lib/seriesPlan.ts`, `app/goals/GoalPlan.tsx`, `app/TaskRow.tsx`, `app/today/DayEntryRow.tsx` and `lib/localData.ts`.
- Go: `internal/agenttools/data.go`.
