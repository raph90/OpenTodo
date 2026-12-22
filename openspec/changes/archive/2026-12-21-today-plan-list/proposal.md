## Why

The owner plans the day from Today as often as from the calendar, and wants the calendar's "Plan from a list" beside Today too: pick tasks from the Inbox, a project, a label or a saved view and put them on today.

## What Changes

- Today's page menu gains **Plan from a list**, which opens the calendar's planning list in the side panel (same sources, same remembered source).
- Dragging a task from the list onto Today plans it for today; onto a part of the day's heading (Morning, Afternoon, Evening, Any time) plans it for today in that part; onto a sidebar project, label or the Inbox does what a drop there does. Focus a task and press s or Enter to plan it for today.
- Each placement is one step with Undo. The list's hint reads "Drag a task onto Today" beside Today.

## Capabilities

### Modified Capabilities

- `time-blocking`: the planning list also opens beside Today.

## Impact

New `web/src/app/task-list/TodayPlan.tsx`, `TodayPlanHost.tsx` (lazy); `lib/undoActions.ts` (`todayPlanUndoable`); `PlanPanel.tsx` (`togglePlanPanel`, hint); `ListMenu.tsx`, `TaskListView.tsx`. No data or server change.
