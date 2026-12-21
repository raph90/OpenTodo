## Why

With a task open in the side panel beside the calendar, its subtasks could only be scheduled by opening each one. The owner wants to drag them onto the calendar, as the planning list's tasks drag.

## What Changes

- Beside the Day, Week, Month or Plan calendar, an open subtask's title in the task panel drags onto a time or a day, as a planning list row does. A click still opens the subtask; the reorder handle still reorders.
- Elsewhere (no calendar on screen) subtasks do not drag out.

## Capabilities

### Modified Capabilities

- `time-blocking`: subtasks in the task panel drag onto the calendar.

## Impact

`web/src/app/calendar/planActions.ts` (new: the calendar's drag actions registry, moved out of `PlanPanel.tsx` so the task panel need not load the planning list), `web/src/app/task-detail/Subtasks.tsx`. No data or server change.
