## Why

Stage (b) of the approved project-dates design: a project page should show when its sub-projects run, and let the owner move them, without a second timeline to learn.

## What Changes

- A project's timeline layout leads with a Sub-projects group of bars, one per sub-project, from its start to its deadline, in place of the plain sub-project list.
- Undated sub-projects wait under Unscheduled; dropping one on a day sets its deadline.
- Drag, edge drags, arrows and Shift with the arrows edit a sub-project's dates through the project-dates rule; a refused change shows the rule's message and changes nothing.
- Opening a sub-project's row goes to that project.
- `TimelineView` takes an optional editor for rows it does not write as tasks.
- Left for later (stage c and follow-ups): the parent's band behind its children, the clash flag on a bar, and the all-projects timeline.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-timeline`: sub-projects on the timeline.

## Impact

- `web/src/app/TimelineView.tsx` (the editor prop and the group's unit), `web/src/app/TaskListView.tsx`, `web/src/lib/projectDates.ts` (`roadmapRows`, `roadmapEditor`), the projects guide.
