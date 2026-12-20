## Why

The goal's Add to plan panel lists every open task in one alphabetical group, which is long and unlike the Calendar's planning list, where the owner picks a list, project, label or saved view first. The owner wants the same planning interface in both places.

## What Changes

- The Add to plan panel gets the Calendar's "Plan from" picker. Its sources are Habits and Activities, then the Calendar's own: Inbox, No date, Earlier, every project, label and saved view.
- The panel lists the chosen source only: its open habits, its listed activities, or its open tasks in the Calendar's order. Tasks already on this goal's plan, habits, check-ins and activities are left out of task sources.
- The choice is remembered per device for goal plans, apart from the Calendar's. Habits is the first choice.
- The find field filters the chosen source. A day's + keeps its picker over everything.

## Capabilities

### Modified Capabilities

- `goal-plans`: the Add to plan panel chooses its source like the Calendar's planning list.

## Impact

`web/src/app/goals/GoalPlanPanel.tsx` reuses `planSources`, `resolveSource` and `planSourceTasks` from `web/src/app/calendar/planSource.ts`. `docs/goals.md`. No data or server change.
