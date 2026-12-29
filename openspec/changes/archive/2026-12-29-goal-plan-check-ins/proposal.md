## Why

A habit check-in on a goal's plan shows only an open or a ticked circle. When the habit is failed, skipped or done as its tiny version on that day, from Today or Habits, the plan still draws an empty circle, so the plan does not show what happened. Setting a check-in's day from the plan is limited to the tick: there is no way to skip or fail it, or to note why.

## What Changes

- Logging a day through the server (the API's habit log, the assistant's `log_habit`, `ot`) while that day and later days have open planned check-ins wrote the first later day without a record and moved the series past the plan, leaving the planned day open. It now writes the planned day's check-in, as the web app does.

- A planned habit check-in shows its day's mark, as the Habits page draws it: a tick for done, half for the tiny version, a horizontal line for skipped, a red circle with a cross for failed, dashed for a missed day, on a goal's plan and on the Plan tab. No word stands beside the row ("Missed" goes too); the mark says it.
- A planned check-in's menu, opened from its ⋯ button or by right-clicking the row, offers Done, Tiny version, Skipped and Failed (the current one ticked; choosing it again reopens the check-in) and Note…, which opens the day's note as on Habits. Each choice is one undoable change.
- A right-click on any planned row opens its menu.
- Ticking a skipped or failed check-in completes it, as before.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: how a planned habit check-in is drawn, and setting its day from the plan.

## Impact

- Go: `internal/habits/view.go` (the log's planned day).
- No op schema change: a check-in's day is its occurrence record's `completed_at`, `skipped`, `failed` and `tiny`, as on Habits.
- Web: `lib/goalPlan.ts`, `lib/goalPlanActions.ts`, `app/goals/GoalPlan.tsx`, `app/goals/PlanTab.tsx`, a shared `app/goals/planCheckIn.tsx`.
- Scores are unchanged: a failed or skipped check-in already counts as missed, outside an away period.
