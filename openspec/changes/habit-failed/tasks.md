# Tasks

## 1. Data and calculation

- [x] 1.1 Task field `failed` in the op schema; regenerate op schema, v1 surface and OpenAPI; `go test ./internal/sync ./internal/httpapi` passes
- [x] 1.2 `failed` mark and day state, streak, strength, last seven and at-risk in `habits.ts` and `internal/habits`; vectors for a failed day breaking a streak where a skip does not; `npx vitest run src/lib/habits` and `go test ./internal/habits` pass
- [x] 1.3 Trends count a failed day as due and not kept; goals leave skips out and count failed as missed; tests for "down 100%" with Failed, no change with Skipped, and two kept of three in a goal

## 2. Writing it

- [x] 2.1 `failed` through `planActOn`, `planPastDay` and `planLog` (today moves on, Clear takes it back); Go `PlanLog` and `PlanActOn`; tests on both sides
- [x] 2.2 `log_habit`, the REST log route and `ot` accept `failed`; golden tool text updated; tests

## 3. Screens

- [x] 3.1 **Failed** in every day menu (board, habit page, calendar, phone); tests that it writes a failed day
- [ ] 3.2 The cross in the thread, month grid, year, board and phone strip; tests and stories; `make ui-lint`; `make shots` of the Habits board and a habit page at 1280 and 390 px, light and dark

## 4. Docs and checks

- [x] 4.1 Habits guide page, `fork/CHANGES.md` row, changelog fragment; `make docs` and `make docs-check`
- [ ] 4.2 `npm test` and `npm run build` in `web/`, `go test ./...`, `make check`
