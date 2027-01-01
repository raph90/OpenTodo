## Context

A goal's plan (`lib/goalPlan.ts`) is the tasks carrying the goal in `plan_goal_id`/`plan_goal_ids`, each on its due date, laid out in weeks and months, scored kept ÷ (kept + missed). Goal links (`goal_link`: habit, project, label, with weights) only feed the goal's progress (`lib/goals.ts`), where a project counts `t.project_id === proj.id`. The plan already draws a linked project's deadlines (and its sub-projects') as non-counting lines. The owner's decisions (2027-01-01) are recorded below.

## Goals / Non-Goals

**Goals:** the plan shows what the links ask for; one row per thing; scores count everything with a tick or circle; dragging writes only what planning writes today.

**Non-Goals:** storing linked items; hiding one linked task from a plan; showing linked items to the assistant (no server computation of plans exists); quarter headings.

## Decisions

### D1. Derived, never stored
A pure `linkedPlanItems(goal, links, tasks, projects, labels, window, ctx)` returns the plan items a goal's links ask for. `goalPlan` and `planPeriod` merge them with the planned tasks. Nothing is written until the user drags. Alternative rejected: writing the goal onto every linked task and a record for every habit day (hundreds of writes for a big project, cleanup on every unlink, and it would bring back Remove from plan).

### D2. The window
Linked items show from the goal's start date (the week it was created when it has none) to its end date, both included. Outside it, only planned items show, as today. The plan's first week stays the earliest of this week and its earliest item.

### D3. Dedup
An item is keyed by its task id; a habit day by the habit and date. A planned task or planned check-in wins over its derived twin, so it keeps its menu (Remove from plan) and shows once. A sub-goal's linked items show on its parents' plans, as planned items do (`parents`).

### D4. Habits
- No target (fixed days, every day): a derived check-in on each scheduled day in the window, drawn and judged as a planned check-in (`planStatus` with the habit's record when one exists, open otherwise).
- A target of n a week or a month (`habitTarget`): n circles on the week's heading or, for a month, on the month's heading (the months row shows when the plan spans one month too, for a monthly habit). Check-ins in the period fill circles in day order, each with its weekday's letter under it (a month's circle: its day of the month). A planned check-in in the period is a placed circle: it shows its letter, and the habit shows on that day. A check-in on another day fills a circle; a placed circle left open is pending until the period ends. When the period ends, unfilled circles are missed; until then they are pending. Dragging an empty circle onto a day of the period plans that day's check-in (the existing `planOnDays`). Each circle counts once: a placed circle and its day's row are one item.
- Avoidance habits: their scheduled days, judged as planned avoidance check-ins are now.

### D5. Tasks from projects and labels
A linked project means the project and every live, unarchived descendant. A task, open or done, not deleted, not a habit or check-in:
- do date in the window: a row on that day, with its tick, judged by `planStatus`;
- start date in the window: a row on that day with a start icon instead of the tick, opening the task; never counted;
- both: both rows;
- time sector, no do date and no start date: in its period's "From this time sector" group — a week's under that week's heading, a month's under that month's, a quarter's under its first month inside the window; only when the period overlaps the window. It counts as kept when done, missed once its period has ended open, pending otherwise. Dragging it onto a day sets its do date, which clears its sector, as every dating write in the app does (time-sectors D2).
- a do date and a sector: the do date only.
A repeating task shows its current occurrence as a do-date row.

### D6. Score
Every item with a tick or circle counts: planned items, derived habit days, period circles, do-date rows and sector items. Start rows and project deadline lines do not. An item linked through two links, or shown on several goals, counts once on each plan.

### D7. Menus
A derived item has no Remove from plan; its menu keeps what the item is (Move to… for a task, the day's choices for a check-in). Moving a derived task sets its due date.

### D8. Undated source
Add to plan's "Plan from" gets "Undated" first after Habits and Activities: open tasks of the goal's linked projects (with descendants) and labels with no due date, no start date and no sector, not already on this plan.

### D9. Linked items above the plan
The Breakdown section moves above the plan, titled as now, with a fold button; the fold is kept per device (`deviceStorage`), open by default.

### D10. Sub-project progress
`evaluateGoal` counts `project_id` in the project and its live descendants. `goalTasks` and the goals list use the same set.

## Risks / Trade-offs

- A large project adds hundreds of rows to a plan → rows are only built for the visible range (open weeks), and `linkedPlanItems` runs once per render, memoised on tasks, links and projects.
- Derived habit days for a daily habit over a long goal → the same; a closed week shows only its score.
- The score of existing plans changes once linked items count → intended (owner: everything with a circle counts).
