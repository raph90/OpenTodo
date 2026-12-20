## 1. Data

- [x] 1.1 Declare `plan_goal_id` on tasks in `internal/sync/ops.go`; regenerate the op schema, OpenAPI and the v1 surface
- [x] 1.2 Add `plan_goal_id` to the web `Task` type

## 2. Rules

- [x] 2.1 `web/src/lib/goalPlan.ts`: item status (kept, missed, pending, excluded), plan weeks, week and plan scores
- [x] 2.2 `goalPlan.vectors.json` and its test: done early, done late, skipped, skipped while away, today undone, today done, future, no day, after the end

## 3. Actions

- [x] 3.1 `web/src/lib/goalPlanActions.ts`: plan a habit check-in, an activity and a task on a day; move; remove; each one undoable batch
- [x] 3.2 Tests: each kind planned, moved and removed; undo; a planned check-in on an off-schedule day shows in Habits and on Today

## 4. Screens

- [x] 4.1 `GoalPlan.tsx`: the Plan section with foldable weeks, days, item rows, kept and missed marks, week and plan scores
- [x] 4.2 `GoalPlanPanel.tsx`: the Add to plan panel (find, Habits, Activities, Tasks) with drag onto days; drag back to remove
- [x] 4.3 Phone: a day's + picker sheet; item menu Move to… and Remove from plan; keyboard Plan on…
- [x] 4.4 Goal page: Plan section and Plan action; goals list: plan score
- [x] 4.5 Tests for the section, panel, phone picker and goals list score; stories

## 5. Assistant

- [x] 5.1 Task output and `update_tasks` carry `plan_goal_id`; Go tests

## 6. Docs and checks

- [x] 6.1 Goals guide: Plans; changelog fragment; fork notes
- [x] 6.2 Screens at 1280 and 390, light and dark; ui-reviewer
- [x] 6.3 `make check`
