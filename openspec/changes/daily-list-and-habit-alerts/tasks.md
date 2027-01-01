# Tasks

## 1. Habit reminders

- [x] 1.1 Reproduce the late firing in `reminderWatcher.test.ts`, shell schedule tests and `internal/push/instance_test.go`. Cover completed, failed, skipped, reopened, partial and adjacent days.
- [x] 1.2 Align the watcher, phone schedule and push decisions. Verify the focused tests, check the notification worker and update `docs/reminders.md`.

## 2. Daily lists

- [x] 2.1 Add the chosen Done header and mixed metadata examples in the workbench. Record the decision and check story coverage.
- [x] 2.2 Add the overview plus and seed the new goal form. Test keyboard creation and cancel in `goalsTree.test.tsx` and update `docs/goals.md`.
- [x] 2.3 Apply the divider, shade and checkmark only to built-in completed groups in Today and projects. Verify count, fold, visibility and an ordinary section named Done.
- [x] 2.4 Align mixed project metadata in existing columns. Check rows with and without estimates and dates, including project habits. Preserve narrow reflow.
- [x] 2.5 Fold separate calendar events by day in both lists. Test mixed events, event-only days, no events, keyboard use and switching grouping. Update the guide.

## 3. Integration

- [x] 3.1 Record fork and changelog entries. Verify strict OpenSpec validation, English extraction, docs checks and UI lint.
- [ ] 3.2 Run `npm test` and `npm run build` in `web`, `go test ./...` and `make check`. Check the bundle budget and both themes at 390 and 1280 px.
- [ ] 3.3 Confirm on a phone that settling a day cancels the outstanding notification without losing the next day.
