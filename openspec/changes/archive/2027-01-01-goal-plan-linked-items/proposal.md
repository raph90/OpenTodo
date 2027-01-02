## Why

A goal's plan shows only what was put on it by hand. A goal linked to a habit, a project or a label already says what sticking to it takes: the habit's days, the project's dated tasks, the label's tasks planned for a week. None of it is on the plan, so the plan does not show what to do. A linked project also counts only its own top-level tasks towards the goal, so "Get ready for the wedding" reads 8/10 while the wedding project and its sub-projects hold hundreds.

## What Changes

- A linked project counts the tasks of its sub-projects, at every depth, towards the goal's progress.
- The goal page's linked items (the Breakdown) move above the plan and fold; the fold is remembered on the device.
- A goal's plan, and the Plan tab, show what the goal's links ask for between the goal's start and its end date, worked out when drawn and never stored:
  - a linked habit on fixed days: its check-in on each of them;
  - a linked habit done n times a week or a month: n circles under the week's or month's heading; any check-in in the period fills one, with its weekday's letter under it; dragging a circle onto a day plans that day's check-in, and the habit then shows on that day;
  - a linked project (with its sub-projects) or label: each task on its do date, with its tick; a row with a start icon, and no tick, on its start date;
  - a task with a time sector and no do or start date: under its week's or month's heading (a quarter's under its first month in the plan), in "From this time sector"; dragging it onto a day sets its do date (in place of its sector, as anywhere in the app).
- An item that is both planned by hand and linked shows once.
- Every item with a tick or a circle counts in the plan's score; start rows do not. A period's circles left unfilled when it ends are missed.
- Linked items have no Remove from plan: the link decides them.
- Add to plan gains an "Undated" source: the open tasks of the goal's linked projects and labels with no do date, no start date and no time sector.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: linked items on a goal's plan and the Plan tab, period circles, "From this time sector", the Undated source, and the linked items above the plan.
- `goals`: a linked project's progress counts its sub-projects' tasks.

## Impact

- Web only: `lib/goals.ts` (sub-project tasks), a new pure `lib/goalPlanLinks.ts` (linked items), `lib/goalPlan.ts` (merged items, period circles, sector items, score), `lib/goalPlanActions.ts` (dragging circles and sector items), `app/goals/GoalPlan.tsx`, `app/goals/GoalPlanPanel.tsx`, `app/goals/PlanTab.tsx`, `app/goals/GoalPage.tsx`.
- No op schema change: dragging writes what the plan writes today (a task's due date, a planned check-in), and everything else is derived.
- The server does not compute goal progress or plans, so there is no Go twin to change.
