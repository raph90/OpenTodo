# Tasks

## 1. Data

- [x] 1.1 `task.habit_activity` and the `effect` entity (D1, D3) in `internal/sync/ops.go`; `collections.go`, `uniqueIDs`, personal scope, export and trash with the source; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`, `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`; `go test ./internal/sync ./internal/httpapi` passes
- [x] 1.2 Web types, Dexie table and readers for `effect` and `habit_activity` (`types.ts`, `db.ts`, `localData.ts`, `ops.ts`); an effect of a trashed activity is hidden and comes back on restore; `npx vitest run src/lib/db src/lib/ops` passes

## 2. Activities out of habit views

- [x] 2.1 `isActivity` in `web/src/lib/activities.ts`, used by every habit view selector (D1); a test renders the Habits list, board, overview, Today strip and deck, week at a glance, calendar, weekly review and habit pickers with Gym and Takeaway and finds only Gym
- [x] 2.2 `habits.IsActivity` in Go, used by habit readers, streaks, strength, reminders, the habit job and `list_habits` / `get_habit` / `log_habit`; a Go test lists each reader with an activity present; `go test ./internal/habits ./internal/agenttools ./internal/reminders` passes
- [x] 2.3 Activities are never tasks in a list: placed for the Inbox rule (web `inbox.ts`, Go `internal/inbox`, the agent tools, `ot` and the measure counts, with two shared vectors) and left out of filter views; `go test ./internal/inbox` and `npx vitest run src/lib/inbox` pass

## 3. Logging

- [x] 3.1 `planActivityLog` (add, exact, never below zero, no check-in) and `parseActivityInput` / `matchActivity` (exact wins, prefix or word, ambiguous names listed) (D2); tests: one tap 20 g, `choc 45`, `choc 45g`, `ch 1` ambiguous, zero refused, two devices offline give 65 g
- [x] 3.2 `activityActions.ts`: `createActivity`, `updateActivity`, `deleteActivity`, `logActivity` (with Undo toast), `setDayTotal`, `addEffect`, `updateEffect`, `removeEffect`; tests: Undo restores the total, a trashed activity's effects come back with it
- [x] 3.3 Go twin of the log plan for server writes, through `ApplyStrict` and `NotifyApplied`; `go test ./internal/habits` passes with the same cases

## 4. Effects on measures and goals

- [x] 4.1 `activityAmounts` on web and in `internal/measures`, with `activities.vectors.json` run by both (D4): Savings £3,170, a set value including its day (£3,050), treat kcal 238.5, takeaways £56 a week; `npx vitest run src/lib/activities src/lib/measures` and `go test ./internal/measures` pass
- [x] 4.2 Counted measures include activity amounts in value, chart, change and history ("Takeaway ×2 · +£28", not editable); `get_measure` and `ot measures` agree; test on Takeaway spend £56
- [x] 4.3 `goalAverage.ts` source `activities` (`metric_source: "activities"`, empty days 0) and the goal page's "Today 420 / 600 kcal" line; tests for ≤ 600 treat kcal a day and ≤ £40 takeaways a week; existing Average tests pass unchanged
- [x] 4.4 The `since` source reads tallies too (D5); test: Days since Takeaway reads 6, and a partial amount day counts

## 5. Screens

- [x] 5.1 Habits space tab switch (Habits, Activities) in the header actions, stored per device, routes `/habits/activities` and `/habits/activities/<id>`; test: switch, reload, the Activities tab shows
- [x] 5.2 Activities tab: rows (serving, effects line, today's total), tap logs, long press / right-click / context-menu key opens the amount dialog, Today and Yesterday totals editable, New activity, empty state with the guide link; tests for tap, amount and editing a total
- [x] 5.3 An activity's page: Last 4 weeks, Moves with effects editable in place and Add effect (counted measures and goals from activities only), daily bar chart, history by day, Edit and Delete in the menu; tests: add "+14 Takeaway spend", a deleted target shows Deleted
- [x] 5.4 Chip row on the Habits screen and the phone's Habits screen, absent without activities; "Log activity…" in `palette/registry.ts` with no shortcut; tests for both
- [x] 5.5 Goal form: Average source "From activities" with effects added in place; test creates ≤ 600 treat kcal a day from Chocolate and Takeaway
- [x] 5.6 Stories for the new components; `make ui-lint`; `make shots` of the Activities tab, an activity's page, the chip row and the goal form at 1280 and 390, light and dark; ui-reviewer findings fixed; chrome stays 2 rows and one vertical scroller (`budget.json`)

## 6. Assistant, REST, CLI

- [x] 6.1 MCP `list_activities`, `create_activity`, `log_activity` (D7), in `notInApp`; goldens and tool counts updated; tests: log by name, ambiguous name, future date refused, encrypted account refuses names; `go test ./internal/agenttools ./internal/mcp` passes
- [x] 6.2 REST routes in `internal/httpapi/activities.go` with signed-in policy, agent route through `log_activity`, demo write budget, OpenAPI examples; tests: log by name 201, no session 401, unknown name 404, zero 400; `go test ./internal/httpapi` passes
- [x] 6.3 `ot activities` and `ot log <name> [amount] [--date]` with local matching, schemas and dry-run; `go test ./internal/cli` passes

## 7. Docs and checks

- [ ] 7.1 `docs/activities.md` (D8) and one line each in `habits.md`, `goals.md`, `measures.md`, `mcp.md`, `cli.md`; `api.md` rows; test: `?` on the Activities tab opens the guide; `make docs` and `make docs-check` pass
- [ ] 7.2 Changelog fragment `changelog.d/Added/activities.md` and a `fork/CHANGES.md` row; `node scripts/i18n/extract.mjs --write`
- [ ] 7.3 `npm test` and `npm run build` in `web/`, `go test ./...`, `make check` pass
