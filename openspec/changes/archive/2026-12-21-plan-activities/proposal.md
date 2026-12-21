## Why

The owner plans activities (a run, reading, the gym) the way they plan tasks: onto a time on the calendar, or from the quick-add line. Today an activity can only be logged, or linked to a task that already exists.

## What Changes

- The planning list gains an **Activities** source. Dragging an activity onto the Day, Week or Days grid, the Month, the Plan view or a slot, or pressing s on it, makes a new task named as the activity at that time or day. The task carries the activity's estimate and logs the activity when it is completed. The activity itself is never moved.
- In quick add, `&name` names an activity when no member of the target project answers to it, the way `+30m` sets an estimate. The chip reads the activity's name, and the new task is linked to it. A member always comes first.
- Each scheduling is one step with Undo.

## Capabilities

### Modified Capabilities

- `activities`: activities are scheduled from the planning list.
- `natural-language-capture`: `&name` may name an activity.

## Impact

New `web/src/lib/scheduleActivity.ts` and `web/src/app/calendar/activityDrop.ts`. Changed:

- `planSource.ts` and `PlanPanel.tsx` (the Activities source, with prefixed drag ids);
- `CalendarView`, `MonthView` and `PlanView` (drops);
- the `nlp` parse, attributes and quick add (`activities` context, `activityId`);
- `ops.ts` (`activity_id` on a new task: the task-activity effect);
- `QuickAdd.tsx` and `localData.ts` (`useActivityRefs`, read only while the line has an `&`);
- the chips and field rows.

This is a web-only change, with no op schema change. The Go quick-add parser is unchanged: the shared vectors carry no activities.
