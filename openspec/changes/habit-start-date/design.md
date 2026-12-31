# Design

## Context

`firstDay` in `web/src/lib/habits.ts` and `internal/habits/habits.go` takes the earlier of the due date and earliest record. `habitDays` and `DaysWith` leave older dates blank. The task's `start` affects planning and `due` anchors recurrence. Neither is a safe history setting.

## Goals / Non-Goals

Extend eligible history consistently without changing today's schedule. Do not add a second recurrence engine, reset recorded streaks by hiding earlier data or create synthetic completions.

## Decisions

1. Add nullable `task.habit_start_date` (`kDate`, non-content, default null) in `internal/sync/ops.go`. No field rename, bulk migration or new dependency. Store the explicit choice, not the inferred first date. Omission preserves the setting; null clears it. Validate calendar dates through logical today at user entry, not against a receiving device's wall clock during replay.
2. Treat the date as a lower bound that can extend, not trim, inferred history. Use the earliest of the explicit date, current occurrence and earliest live evidence in the same date basis. Retain earlier records even after clearing the field. Apply the existing schedule predicate, not a record for every intervening day. Preserve recurrence phase, exceptions, split ranges and graduation gaps. Read the setting from the lineage root; editing a later piece targets the authorized root in the same batch. Refuse a history edit if the root cannot be resolved or edited.
3. Apply the boundary to schedule walks, target periods, avoidance counts, history, kept days and eligibility in both engines. Convert stored occurrence days to viewer days once using existing time-zone and day-start helpers. `planLog`, `planSetDay` and Go `PlanLog` continue to select the owning piece. Do not alter the special current overdue occurrence behavior. Extending history creates no confirmations; existing rolling stats react only to completed dates.
4. Share `HabitFormDialog` and `HabitInput` for creation, conversion and editing. Include only changed settings in the existing undoable batch. Keep `created_at`, `start`, `due`, reminders and recurrence intact for a date-only edit. Use the existing task write APIs and MCP tools with their current access checks. Return the optional saved date alongside `current_date` in habit reads. No new route.
5. Reuse the date input and footer in the existing sheet. The maintainer delegated the layout choice for `Proposals/habit-start-date` under `web/src/proposals/`. Use B (below frequency) instead of A (beside it) to keep the date readable on phones. Apply "One feature, one place", "Words on screen" and "Close or Done". Record the choice in `docs/design-decisions.md`. No new navigation or shortcuts. Stay within two chrome rows, seven default task properties, six primary destinations and three vertical scroll regions.

## Risks / Trade-offs

- Extending history changes calculated metrics: show missed Build days and clean Avoid days, never write those results as records. Keep the existing target and amount rules.
- A long history can slow calculations: bound visible grid queries to their requested dates and exercise long histories in both engines.
- Mixed versions: older readers may omit earlier blank days. They must not erase the date on unrelated edits. Test this through sync and export.

## Migration Plan

Ship additive schema support before the editor. Existing habits need no writes. A rollback hides editing but retains the field and normal occurrence records. No additional image dependency or persistent in-memory cache.
