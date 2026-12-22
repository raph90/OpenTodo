## Why

Stage (c) of the approved project-dates design: see every project's dates at once, and plan a goal against the deadlines of the projects it is linked to.

## What Changes

- The Projects page's menu offers **Show as timeline** and **Show as table**; this device remembers the choice.
- As a timeline, every project in the table's order and folding is a row with a bar from its start to its deadline, sub-projects indented under their parent. Bars move through the project-dates rule for those whose role allows; a clash sync kept is flagged; opening a row goes to the project.
- A goal's plan shows the deadline of each project the goal is linked to, and of their sub-projects, on its day; the line opens the project.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-timeline`: all projects on a timeline.
- `goal-plans`: project deadlines on a plan.

## Impact

- `web/src/app/ProjectsView.tsx`, new `web/src/app/ProjectsTimeline.tsx`, `web/src/app/goals/GoalPlan.tsx`, `web/src/lib/projectDates.ts` (`projectRow`, `goalDeadlines`), the projects and goals guides.
