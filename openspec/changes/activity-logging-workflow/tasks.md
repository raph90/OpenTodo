# Tasks

## 1. Dated logs

- [x] 1.1 Include `habit-start-date` in the same PR. Verify backfill, server parity and Undo without rescheduling.
- [x] 1.2 Propose `activity-log-dialog` against the current `activities` requirements and `activity-open-plus`. Verify the new scenarios replace immediate "+" writes in both list and search, without removing explicit quick logging.
- [ ] 1.3 Verify the dialog step before archive: `activities.test.tsx` covers keyboard, Cancel, date, amount, note and Undo. Check the revised Activities guide against the phone menu.

## 2. Outcomes and readings

- [x] 2.1 Propose `avoidance-outcomes` with a shared table for clean, skipped, slipped and historical failed days. Verify each row specifies streak, strength, goal, effect and serving behavior.
- [ ] 2.2 Verify that step with `go test ./internal/habits ./internal/stats`, matching web vectors, phone day menus and updated habit guides. Check a mode switch and two concurrent outcomes.
- [x] 2.3 Propose `activity-stat-readings` alongside the current rolling stats delta. Verify the chosen workbench design shows two occasions over one confirmed day as 14/week without claiming 14 logs.
- [ ] 2.4 Verify the readings step with `statPeriod.test.ts` and `stats.test.tsx` for first reading, unchanged score, confirmed zero, exclusions, expiry, unfolded members and corrections. Compare the Stats guide to the rendered calculation.

## 3. Private links

- [x] 3.1 Propose `linked-activity-logs` and validate the preview design with fixed and proportional examples. Include an aggregate legacy tally and a same-day manual match.
- [ ] 3.2 Check Go and TypeScript fixtures for stable identity across date moves, exact totals, unlink, Undo, replay, concurrent cycles and denied access. Verify history, totals, API and MCP agree on the same inputs.
- [ ] 3.3 Verify the preview rejects stale inputs and preserves original entries after unlink. Confirm the Activities guide explains historical matching and the one-hop limit.

## 4. Cards in dashboards and saved views

- [ ] 4.1 After the dialog step, propose `view-action-cards` with `custom-views` deltas. Show both workbench alternatives for a view with cards alone, a filtered list with cards and a mixed dashboard. Confirm the chosen design fits eight activity actions plus a dated habit action without using nine panels.
- [ ] 4.2 Test both editors in `ViewsView.test.tsx` and `views.test.ts` for independent action choices, reordering, unavailable items, separate details, keyboard focus, Undo and offline sync. Verify six existing panels still work and logged activity dates do not change the habit date.
- [ ] 4.3 Check query validation, empty results, counts and the last card removal in the app, REST and MCP. Verify card-only views never show all tasks, malformed filters still fail and export preserves configuration. Run `go test ./...`, then `npm test` and `npm run build` in `web/` for the web checks. Update both guides and run `make docs-check`.

## 5. Phone calendar

- [x] 5.1 Disable horizontal swiping between dates on the phone grid. Check Day, Week and Days and desktop scrolling in `calendarView.test.tsx`.

## 6. Integration gates

- [ ] 6.1 Verify guides, changelog and fork entries for the combined release. Run focused tests, `make docs`, `make docs-check` and strict OpenSpec validation. Leave the full suite to CI.
- [ ] 6.2 Repeat on a fixture dashboard and saved view: log yesterday's cake, match an existing sugar entry, confirm that date, inspect the rate and undo both actions separately. Verify the original entry survives and a second device agrees after sync.
