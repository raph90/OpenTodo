# Goal plans — design

Agreed with the owner on 2026-12-20. To be built as one fork OpenSpec change, `goal-plans`.

## Why

The owner tracks a goal by its number, for example body fat measured down to 19 % by an end date. The number alone does not say what to do each week, and does not show whether the owner is doing it. The owner wants to plan concrete things on concrete days, such as "Tuesday: gym", and to see how closely they keep to that plan. A missed item should be visible as a miss.

The plan does **not** forecast the goal's number. It tracks whether the owner keeps the plan, beside the goal's own progress.

## Decisions

| # | Decision |
|---|----------|
| D1 | A plan belongs to a goal with an end date (`target_date`). It runs from the week of its earliest planned item or this week, whichever is earlier (the end date's week once the goal has ended), to the week holding the end date. Weeks start on the user's week start and are numbered from the plan's first week. |
| D2 | A planned item is an ordinary task carrying one new field, `plan_goal_id`. Its day is the task's due date. There is no separate plan entity. |
| D3 | Three things can be planned, each mapped onto what already exists: **a habit check-in** (that day's occurrence of the habit), **a task** (the task itself), and **an activity** (a new task titled as the activity, linked to it by a task → activity effect, so completing it logs the activity). |
| D4 | Planned items appear everywhere their kind already appears: Today, the Calendar, Upcoming, Habits, Search, the assistant. Nothing new is drawn outside the goal page except the plan score on the goals list (D11). |
| D5 | **Kept** means the item is done on or before its day. **Missed** means its day has ended and it is not done. A skipped habit check-in counts as missed, except inside the habit's away period, where it does not count. |
| D6 | The plan is per week. There are no templates. The owner moves an item by dragging it to another day, which changes its due date. A past item can be moved too, so something done on Wednesday that was planned for Tuesday counts once it is dragged to Wednesday. |
| D7 | **Plan score** = kept ÷ (kept + missed), over items whose day has passed plus items already done today. Future items, and today's items not yet done, do not count. With nothing counted, no score is shown. It is shown for the whole plan and for each week. |
| D8 | Removing an item from the plan clears `plan_goal_id`. It leaves the plan and the score, and is not counted as missed. The task itself stays, with its due date. Deleting the task also removes it. |
| D9 | The plan score is separate from the goal's progress. It never changes the goal's metric, its measure or any stat. |
| D10 | The plan is a section on the goal page, not a page of its own. |
| D11 | On the goals list, a goal with a plan shows "Plan 82%" beside its progress. |

## Data

- **New task field** `plan_goal_id` (string, default null), declared once in `internal/sync/ops.go` `Schema`. It is additive: generated op schema, OpenAPI and v1 surface are regenerated. It is personal, like the rest of a task's fields. No migration.
- **Habit check-in on a day.** Planning creates the occurrence record for that date, the record a moved check-in already uses (`series_id`, `due.date`), with `plan_goal_id` set. If the habit is already due that day, the plan sets `plan_goal_id` on that day's occurrence record instead of adding a second check-in. Moving it changes the record's `due.date`.
- **Activity on a day.** Planning creates a task with the activity's title, due that day, `plan_goal_id` set, and a task → activity effect (`source_kind: task`, `target_kind: activity`), the link the task page's Activity field already writes. Completing it logs one serving of the activity, exactly as such tasks do today. All of this is one batch, so it is one undo.
- **Task on a day.** Planning sets the task's due date to that day and `plan_goal_id` to the goal. A repeating task plans its occurrence on that day, as a habit does.
- All writes go through `mutate()` / ops. Nothing new on the server writes data.

## Rules (shared by web and server)

A planned item's status on a given today:

- **kept**: completed, not skipped, and completed on or before its day (logical day of `completed_at`, in the user's zone).
- **missed**: (a) its day is before today and it is not kept; or (b) it is a skipped habit check-in outside the away period.
- **pending**: its day is today or later, and it is not kept or missed.
- **excluded**: a skipped habit check-in inside the habit's away period.

Score over a range = kept ÷ (kept + missed); null when both are zero. Week score uses the week's items, and plan score uses all items. Items dated after the end date's week are listed in an "After the end date" group and count like any other.

The rules live in `web/src/lib/goalPlan.ts`, tested with `goalPlan.vectors.json`. There is no Go twin, because nothing on the server reads the score.

## Screens

### Goal page, desktop

- A **Plan** section under the goal's progress, only for a goal with an end date. Its header reads "Plan" and the score, for example "Plan 82%". The page header gains a **Plan** action that opens the side panel. Nothing is added between the header and the content (interface guide rule 4).
- One **foldable group per week**, headed "Week 3 · 12–18 Jan · 4 of 5 · 80%". The current week is open. Past and future weeks are folded, and their fold state is remembered on the device. A folded future week reads "3 planned".
- Under an open week, **every day** is listed, empty days included, so each can take a drop. A day's items are ordinary rows that can be completed in place. A habit shows its colour, a task its project, and an activity its icon. A missed item carries the danger mark, and a kept one is checked.
- **Side panel "Add to plan"**, in the right-hand panel where a task opens. It has a find field and three groups: Habits (open habits), Activities (listed activities, no one-offs) and Tasks (open tasks; the find field reaches any open task). Completed tasks are not offered.
- **Drag** a panel row onto a day to plan it (D3). Drag a planned row to another day to move it (D6). Drag it back to the panel, or choose **Remove from plan** in its menu, to remove it (D8). Keyboard: a row's menu has **Plan on…** with a date choice, so nothing needs a pointer.

### Phone

- The same weeks and days. There is no side panel: each day has a **+** that opens the same picker as a sheet. An item's menu has **Move to…** and **Remove from plan**.

### Elsewhere

- Planned items are normal tasks and occurrences, so Today, the Calendar, Upcoming and Habits show them with no change.
- The goals list shows the plan score beside a goal's progress (D11).

## Edge cases

- **End date moved earlier.** Items after the new end date's week stay, in "After the end date", until moved or removed.
- **End date cleared.** The Plan section hides. Items keep `plan_goal_id`, and the plan comes back if an end date is set again.
- **Goal deleted.** Its items keep their tasks and days. `plan_goal_id` dangles and is ignored. Restoring the goal brings the plan back.
- **Task moved elsewhere** (its due date changed from Today or the task page). It moves in the plan too, because the day is the due date.
- **Task without a due date** but with `plan_goal_id` (the date cleared elsewhere). It is listed under the plan as "No day", counts as nothing, and can be dragged onto a day.
- **Habit not due that day.** A check-in is created for that day, and Habits shows it that day.
- **Workspaces.** The panel offers items of the goal's workspace only.

## Assistant, API, CLI

The server never evaluates goals (their progress is computed in the app), so the plan score is computed in the app as well.

- `plan_goal_id` is a task field, so REST tasks carry it with no new route.
- The assistant's task output shows `plan_goal_id`, and `update_tasks` accepts it (a goal id or null), so the assistant can plan, move or unplan a task like any other edit. Habit check-ins and activities are planned through the app.

## Testing

- `goalPlan.vectors.json`: kept / missed / pending / excluded and scores. Cases: done early, done late, skipped, skipped while away, today undone, today done, future, no day, after the end.
- Web: drag in each kind, move, remove, keyboard "Plan on…", phone + and "Move to…", the week and plan scores, the goals list score, and a planned check-in appearing on Today.
- Go: `plan_goal_id` through the task tools (output and `update_tasks`).
- Screens: goal page with a plan, side panel open, phone plan and picker, at 1280 and 390 px, light and dark. Run `ui-reviewer`.

## Out of scope

- Week templates and "copy last week" (can come later).
- Any forecast of the goal's number from the plan.
- Planning for goals without an end date.
