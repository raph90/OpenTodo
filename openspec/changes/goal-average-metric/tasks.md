# Tasks

## 1. Fields and API

- [ ] 1.1 Add `goal.metric_source`, `metric_habit_id`, `metric_group`, `metric_combine`, `metric_fill` to `Schema` in `internal/sync/ops.go`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; add them to `Goal` in `web/src/lib/types.ts` with defaults in `web/src/lib/ops.ts`; verify `go test ./internal/sync` and `npm test -- ops` in web/
- [ ] 1.2 `internal/httpapi/goals.go`: validate enum values and that `metric_habit_id` names one of the person's habit series (400 `invalid_input`), plus a 401 test; verify `go test ./internal/httpapi -run Goal`

## 2. Calculation

- [ ] 2.1 `averageSettings(goal)` with the conversion table, unit tests for each stored kind; verify `npm test -- goals`
- [ ] 2.2 `averageOf` with `entryValues` and `habitValues` (measured record values, amount tallies, schedule skipping); unit tests for the spec's scenarios: pages 87.5, sleep 7.29 / 79%, Monday morning unchanged, young goal, weekdays-only habit, below direction; verify `npm test -- goals`
- [ ] 2.3 Replace the `average`, `running_average` and `daily_rating` branches of `scoreMetricForGoal`; delete `goalRatings.ts` and its use in `useGoalsModel`; sub-goal rollup uses the new score; update `goals.test.ts` (daily rating keeps 80%, habit points ignored); verify `npm test -- goals`
- [ ] 2.4 Window on linked-item goals in `evaluateGoal`; test the healthy-eating scenario (84%, achieving) and that projects and labels are unaffected; verify `npm test -- goals`

## 3. Chart and history

- [ ] 3.1 `goalChart.ts` `average` case from `averageOf` buckets (rolling line, a dot per bucket, target line); `goalHistory.ts` for ongoing parents; update `goalChart.test.tsx`; verify `npm test -- goalChart`

## 4. Screens

- [ ] 4.1 `GoalForm`: Average settings (source and habit picker, per, combine, fill, window, target with direction, start; Start required for Below); Window for linked-item goals; remove Daily rating, baseline and habit points; verify `npm test -- GoalForm`
- [ ] 4.2 `GoalPage`: value / target card, Achieving / Behind, `HabitValues` list for a habit source, remove `HabitRatings.tsx` and habit-points actions in `goalActions.ts`; verify `npm test -- goals` and `npm run build` in web/
- [ ] 4.3 Strings through `t()` and `make i18n-check`; `make shots` of the three reference goals' pages and the form at 1280 and 390 px, light and dark, reviewed with the `ui` skill

## 5. Docs and release

- [ ] 5.1 `docs/goals.md`: replace the daily-rating and average sections with "Track an average" using the three reference goals and the conversion note; run `make docs` and `make docs-check`
- [ ] 5.2 Changelog fragments `changelog.d/Changed/goal-average-metric.md` (Average metric, conversion, changed Running average scores) and `changelog.d/Removed/goal-daily-rating.md`
- [ ] 5.3 `make check` passes
