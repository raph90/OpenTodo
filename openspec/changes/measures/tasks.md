# Tasks

## 1. Data

- [x] 1.1 `measure` entity (D2), `goal_metric_entry.measure_id` and `mode`, `goal.metric_measure_id` in `internal/sync/ops.go`; `collections.go`, `uniqueIDs`, e2ee content fields, export and trash; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`, `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`; `go test ./internal/sync ./internal/httpapi ./internal/e2ee` passes
- [x] 1.2 Web types, Dexie table and readers for `measure` and the new fields (`types.ts`, `db.ts`, `localData.ts`, `ops.ts`); a deleted measure hides its readings and restores them; `npx vitest run src/lib/goals src/lib/db` passes

## 2. Values and goals

- [x] 2.1 `web/src/lib/measures.ts`: `measureValueAt` (read, counted, automatic) and `readingsOf` (D1, D3 fallback); `measures.vectors.json` with the spec's read, counted and offline-adds cases; `npx vitest run src/lib/measures` passes
- [x] 2.2 `formatMeasure` and `parseMeasure` (number with 0–3 places, duration, percent; locale separators; currency symbol first) and their Go twin; tests: 81.65 → 81.7 kg, "7h 20m" → 440 → 7h 20m, £3,170.50, "seven" refused naming the value, `81,6` in a comma locale
- [x] 2.3 `internal/measures` value functions run the same vectors; `go test ./internal/measures` passes
- [ ] 2.4 Every goal reader (`goals.ts`, `goalAverage.ts`, `goalChart.ts`, `GoalCalculation`, `MetricHistory`, `useGoalsModel`) reads through `readingsOf`; existing goal tests pass unchanged, and a new test shows two goals on one measure (85 of 90, 85 of 100)
- [ ] 2.5 The upgrade (D3): idempotent `measure-of-<goal>` batch on load and in the server job; tests: results identical before and after for `total`, `latest`, `milestone` and `average` goals ("Save £5k" stays £3,200 / 64%); two devices upgrading offline converge on one measure with each entry once

## 3. Habit numbers

- [ ] 3.1 `habitNumberSeries` for streak, strength, rate (1/4/12 wk), amount and value (D5), equal to the habit page; vectors shared with `internal/habits`; tests on web and Go, including a goal on Gym › strength reading 72 and a year of Call mum › streak history

## 4. Automatic measures (server)

- [ ] 4.1 `jobs.Measures` in `internal/measures` (D4): due at each owner's day start, idempotent `auto-<measure>-<date>` entries, the last 7 missed days; tests with a fixed clock: one reading a day, rerun writes nothing new, a 3-day outage fills 3 days
- [ ] 4.2 Sources `inbox`, `overdue`, `open`, `done7`, `share7`, `minutes7`, `since` with scopes all, project (with sub-projects), label and view (`filter.Evaluate`), counting only readable tasks; one test per spec scenario (Overdue #admin 4, P1 share 40%, Days since Tom 34, no back-fill) and one for a shared project's hidden task; `go test ./internal/measures` passes

## 5. Screens

- [ ] 5.1 Goals space tab bar (Goals, Measures) in place of its title row, tab remembered per device; the Measures tab (rows, period in the header menu, New measure in the New menu, empty state with the guide link, "From habits" group); test renders it and finds the 4-week change of Body weight (−2.1 kg, an improvement)
- [ ] 5.2 A measure's page (chart, history with correction and Undo, Record / Add / Set, settings, Value and Used by facts, no input on automatic measures, future date refused); tests for each
- [ ] 5.3 Goal form measure picker (existing, New measure… inline, habit numbers per habit); test creates a goal on a new Squat 1RM measure and one on Gym › strength
- [ ] 5.4 Stories for the new components; `make ui-lint`; `make shots` of the Measures tab, a measure's page and the goal form at 1280 and 390, light and dark; ui-reviewer findings fixed; chrome stays 2 rows (`budget.json`)

## 6. Assistant, REST, CLI

- [ ] 6.1 `/api/v1/measures` routes (D7) with default auth, `.demoDenied()` writes and `demo.go` entries; tests: list, get with habit-number id, record by id and by name, ambiguous name 400 listing both, unknown 404, automatic 400 naming `measure`, future date 400 naming `date`, 401 without auth
- [ ] 6.2 MCP `list_measures`, `get_measure`, `record_measure`, `create_measure`; tests in `internal/agenttools` including the assistant author and Undo
- [ ] 6.3 `ot measures` and `ot measure <name> <value> [--add] [--date] [--note]`; tests in `internal/cli` including `ot measure savings 50 --add`

## 7. Docs and checks

- [ ] 7.1 `docs/measures.md` (D8) with `screens:`; one line and a link in `goals.md`; tools in `mcp.md`; commands in `cli.md`; help test that `?` on the tab and on a measure's page opens it
- [ ] 7.2 `fork/CHANGES.md` row, changelog fragment `changelog.d/Added/measures.md`; `make docs` and `make docs-check` pass
- [ ] 7.3 `node scripts/i18n/extract.mjs --write`; `npm test` and `npm run build` in `web/`; `go test ./...`; `make check`
