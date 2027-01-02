## Why

The owner checks in a habit such as "Salad bar" and wants to record what it was made of (Fish 150 g, Protein 35 g) where the check-in is, and to tell the assistant the same. Today those are separate logs with no tie to the check-in.

## What Changes

- An activity log can belong to a habit check-in: a new `checkin_id` on `habit_tally` (additive), the check-in's record id. It stays an ordinary activity log: it counts in the activity's totals, effects, stats and goals as any other.
- A kept check-in's dialog (the day's note) gets an **Activities** section: the logs tied to it, each opening the log dialog to edit it, and **Add activity** (activity, amount, note) logging one on the check-in's day.
- An activity's History names a tied log's habit: "from Salad bar".
- Taking back or clearing a check-in that has activities keeps them, and its Undo toast offers **Remove activities**, one more undoable step.
- The assistant's `log_activity` accepts `habit` (a habit id) to tie the log to that habit's check-in on the log's day; `get_habit` lists each day's tied activities.

## Capabilities

### Modified Capabilities

- `activities`: activity logs inside a habit check-in.

## Impact

`internal/sync/habitschema.go` (field), generated op schema, `web/src/lib/activityActions.ts`, `web/src/app/habits/DayNoteDialog.tsx`, `web/src/app/habits/habitUndo.ts`, `web/src/app/habits/activities/ActivityPage.tsx`, `internal/agenttools` (log_activity, get_habit), the Activities guide.
