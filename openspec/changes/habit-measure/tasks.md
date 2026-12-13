# Tasks

## 1. Fields

- [x] 1.1 Add `task.habit_measure` (`kBool`) and `task.habit_value` (`kNullableNumber`) to `Schema` in `internal/sync/ops.go` with comments naming this change; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; verify `go test ./internal/sync`
- [x] 1.2 Add both to `Task` in `web/src/lib/types.ts` and the task defaults in `web/src/lib/ops.ts`; verify `npm test -- ops` in web/

## 2. Server

- [x] 2.1 `internal/habits`: `PlanValue` and `ErrNoMeasure`; `view.go` reports `measure` per habit and `value` per day; table tests for value alone (logs done), with done/tiny, on a habit without a measure, with skipped/clear; verify `go test ./internal/habits`
- [x] 2.2 `log_habit` `value` argument and `habit_measure` in the habit task props (refused with `habit_amount > 0`) in `internal/agenttools`; update `internal/mcp/testdata/tools_list.golden.json`; verify `go test ./internal/agenttools ./internal/mcp`
- [x] 2.3 `POST /api/v1/habits/{id}/log` accepts `value` (`internal/httpapi/habits.go`); tests for the shortcut scenario, 400 naming `value`, and 401 without credentials; verify `go test ./internal/httpapi -run Habit`

## 3. Client actions

- [x] 3.1 `setDayValue(recordId, value, note?)` in `web/src/lib/habitActions.ts` (one batch, one Undo, refuses a missing or uncompleted record); tests that take back, Clear and Undo of the check-in remove the value and that Undo of the value keeps the check-in; verify `npm test -- habit` in web/

## 4. Screens

- [x] 4.1 Habit form: Measure switch with unit, hidden while How often is Amount and cleared when Amount is chosen; `HabitInput` carries it; verify `npm test -- HabitForm`
- [x] 4.2 `CheckInNote`: number field for a measured habit before the note, same focus, Enter, Escape and blur rules, touch shows the field at once; tests on the Habits screen, Today strip and habit page; verify `npm test -- CheckInNote`
- [x] 4.3 Habit page: values in the month history and **Value** in the day menu (state first for a day without a record); verify `npm test -- HabitPage` and `npm run build` in web/
- [ ] 4.4 Strings through `t()` and `make i18n-check`; `make shots` of the Habits screen right after checking in a measured habit and of its habit page, at 1280 and 390 px, light and dark, reviewed with the `ui` skill

## 5. Docs and release

- [x] 5.1 `docs/habit-targets.md` "Log a number" (linked from `docs/habits.md`, which is at its word limit) (one number a day; use Amount for counts that add up), `docs/api.md` log route `value`, `docs/mcp.md` `log_habit`; run `make docs` and `make docs-check`
- [x] 5.2 Changelog fragment `changelog.d/Added/habit-measure.md`
- [ ] 5.3 `make check` passes
