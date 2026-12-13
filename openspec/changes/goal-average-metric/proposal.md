# Proposal

## Why

Goals offer three averaging metrics that overlap and confuse: **Average of entries** (mean of every entry, scored by closeness to the target), **Running average** (weekly means, scored by the share of weeks that met the target, not a rolling mean at all) and **Daily rating (0–10)** (a fixed scale with a baseline and habit points). None of them can express everyday goals such as "read 100 pages a week on average over the last 8 weeks, a week with nothing logged counting as 0" or "sleep 7.5 hours a night over the last 4 weeks, an unlogged night counting as 6.5". And habits that record a number (`habit-measure`) cannot feed a goal.

## What Changes

- **One Average metric, configurable.** The metric type **Average** replaces Average of entries, Running average and Daily rating. Its settings:
  - **Source:** entered by hand (the goal's metric entries, as today) or **from a habit**: the number of a measured habit, or the daily amount of an amount habit.
  - **Per:** day or week, and **Combine:** total or average of the values in each day or week.
  - **If nothing is logged:** skip that day or week, or count it as a fixed value (0, 6.5…).
  - **Window:** since the start, or the last N weeks.
  - **Target** with **Above** or **Below**, and an optional **Start** that is the 0% point of the score.
- **The rules.** Only finished days and weeks count; today counts once it has a value. The window never reaches before the goal's start (or its first value), so a goal three weeks old averages three weeks. The goal's **value** is the mean of its days or weeks in the window; it is **achieving** when the value meets the target in its direction. Its **score** is `(value − start) ÷ (target − start)` clamped to 0–100%, which is what a parent goal and the progress number use. For a habit source, days the habit does not repeat are not counted.
- **A window for goals measured by linked items.** The same **Window** (since start / last N weeks) on a goal measured by habits and sub-goals, so "80% healthy eating over the last 4 weeks" scores only the last four finished weeks. Projects and labels are not time-bound and are unaffected.
- **The goal page for an Average goal.** Progress shows "87.5 / 100 pages", Pace shows **Achieving** or **Behind**, and the chart plots the rolling value at the end of each finished day or week against a target line, with each day or week as a dot. A goal fed by a habit lists the habit's days, read-only, with a link to the habit, instead of its own metric history.
- **Removed: Daily rating and habit points.** The Daily rating option, its ratings panel and the habit points rules go. **BREAKING (behaviour, not op format):** a habit's points no longer change any goal's score.
- **Older goals are converted when read, with no data written.** Average of entries becomes Average per day, averaged, skipping empty days, since start. Running average becomes Average per week, averaged, skipping empty weeks, over its window, with its target and direction. Daily rating becomes Average per day, averaged, skipping empty days, start 0, target 10, so its score stays mean ÷ 10. Saving the goal's form writes the new fields. Habit points links stay in the log, unused.

Out of scope:
- Total, Reach a target and Latest value: unchanged.
- Several sources for one metric, or a metric from a project or label.
- A pass/fail-per-week score (the old Running average): its weeks-kept detail is dropped; a goal can say "Below" or "Above" a weekly target and see each week as a dot.
- Assistant, MCP and CLI tools for goals.

ROADMAP: no row; follows `goals` and `goal-calculation`. Depends on `habit-measure` for habit values (an amount habit works without it).

No op-format change: additive fields only. No new environment variable.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `goal-calculation`: "Average of entries" is replaced by the Average metric's rules; "Daily rating from habits" is removed; new requirements for the habit source, the linked-items window, conversion of older metrics and the Average goal's page.

## Impact

- **Op schema:** `goal.metric_source` (`kString`), `goal.metric_habit_id` (`kNullableString`), `goal.metric_group` (`kString`), `goal.metric_combine` (`kString`), `goal.metric_fill` (`kNullableNumber`), none content; regenerate the op schema. `metric_window_weeks`, `metric_target`, `metric_start`, `metric_direction` are reused.
- **Web:** `web/src/lib/goals.ts` (an `averageSettings(goal)` normaliser, the bucket calculation, `evaluateGoal` windows), `web/src/lib/goalChart.ts`, `web/src/lib/goalHistory.ts`, `web/src/app/goals/GoalForm.tsx`, `GoalPage.tsx`, `MetricHistory.tsx`, `useGoalsModel.ts`; deleted: `web/src/lib/goalRatings.ts`, `web/src/app/goals/HabitRatings.tsx` and the habit-points actions in `goalActions.ts`.
- **Server:** `internal/httpapi/goals.go` validates the new fields' values.
- **Docs:** `docs/goals.md` (rewrite "Check the calculation" and "Score a day from habits" as "Track an average"), with the three example goals.
- **Archive order:** `goals` and `habit-measure` before this change. The `goals` change's "Derived progress calculation" still names `running_average`; archiving this change after it supersedes that wording through `goal-calculation`.
- **Size:** no dependency; the goal code is lazy. Removing the ratings code roughly offsets the new calculation.
