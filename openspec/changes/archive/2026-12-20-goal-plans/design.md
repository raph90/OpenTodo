## Context

The agreed product design is `fork/plans/2026-12-20-goal-plans-design.md` (D1–D11). This file records how it maps onto the code.

## Decisions

- **D1 A planned item is a task with `plan_goal_id`.** It has no entity of its own. Its day is `due.date`. Everything that shows tasks shows planned items unchanged.
- **D2 A habit check-in is an occurrence record.** Planning a check-in on day D writes the record `occurrenceId(series, D)` (`series_id`, `occurrence_date: D`, `due: {date: D}`, open) with `plan_goal_id`. If a record for D already exists, the plan only sets `plan_goal_id` on it. An open record reads as pending on its date in Habits (`dayState`), and checking in on D completes the same record, so the plan tag stays. A record is keyed by its date, so **moving** a check-in from D to E writes the record for E (planned) and unplans D. **Unplanning** an open record trashes it, and the day returns to the habit's own schedule. A completed record only loses the tag.
- **D3 An activity is a linked task.** Planning an activity writes a task titled as the activity, due D, with `plan_goal_id` and a task → activity effect (`taskActivityEdit`), in one batch. Completing it logs the activity as such tasks already do. Unplanning trashes the task if it is still open; otherwise it only loses the tag.
- **D4 A task keeps its identity.** Planning sets `due` to D (keeping a time if it has one) and `plan_goal_id`. Moving changes `due.date`. Unplanning clears `plan_goal_id` only. A repeating non-habit task is planned like a habit (D2).
- **D5 Rules in one pure module.** `goalPlan.ts` gives each item a status (kept, missed, pending, excluded) and builds weeks and scores. It is tested by `goalPlan.vectors.json`. There is no server twin, because the server never evaluates goals.
- **D6 One batch per action.** Each plan, move and unplan is one `applyBatch`, so one Undo takes it back.
- **D7 UI.** The Plan section reuses `ListGroupHeader` for weeks and ordinary task rows for items. The panel reuses `openPanel` + `PanelFrame`, as the calendar's planning list does, and the drag uses `beginDrag` with `data-drop-target="plan-day:<date>"`. The goal page turns on the side panel slot with `setTaskSplit(true, undefined, 'panel')`. On a phone a day's **+** opens the same picker in a sheet.

## Risks

- Off-schedule check-ins depend on Habits and Today treating an open record on a non-scheduled day as that day's check-in. Tests cover both.
