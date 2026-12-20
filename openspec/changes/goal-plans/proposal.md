## Why

A goal's number, for example body fat down to 19 % by an end date, does not say what to do each week or show whether the owner does it. The owner wants to plan concrete things on concrete days, such as "Tuesday: gym", and to see how closely they keep to the plan. A missed item should count as a miss. Design agreed with the owner: `fork/plans/2026-12-20-goal-plans-design.md`.

## What Changes

- A goal with an end date gets a **Plan** section on its page. The plan has foldable weeks from the plan's first week to the end date's week, with every day listed under an open week.
- Habit check-ins, tasks and activities are planned on days by dragging them from an **Add to plan** side panel. On a phone, each day has a **+** that opens a picker. A planned item is an ordinary task (or habit occurrence) carrying a new field `plan_goal_id`, and its day is its due date. It therefore appears on Today, the Calendar and Habits like any other.
- Planned items are **kept** (done on or before their day), **missed** (their day ended undone, or a skipped check-in outside an away period), or **pending**. The **plan score** is kept ÷ (kept + missed), per week and for the whole plan. It is shown on the goal page and on the goals list.
- Items are moved by dragging them to another day (or with **Move to…**), and removed with **Remove from plan**. Removing an item is not a miss.
- The assistant's task tools show and set `plan_goal_id`.

## Capabilities

### New Capabilities

- `goal-plans`: weekly plans of tasks, habit check-ins and activities for a goal with an end date, and their plan score.

### Modified Capabilities

None. The goal page and the goals list gain the Plan section and score through the new capability. The goal's own calculation is unchanged.

## Impact

- `internal/sync/ops.go`: additive task field `plan_goal_id`. Generated op schema, OpenAPI and v1 surface are regenerated.
- `internal/agenttools`: task output and `update_tasks` carry `plan_goal_id`.
- Web: `lib/goalPlan.ts` (rules and score), `lib/goalPlanActions.ts` (plan, move, remove), `app/goals/GoalPlan.tsx` (section), `app/goals/GoalPlanPanel.tsx` (panel and picker), the goal page and the goals list.
- No new route, no new dependency. Works offline, because every write is an op.
