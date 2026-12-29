## 1. Model and actions

- [x] 1.1 `lib/goalPlan.ts`: the day mark of a planned check-in (done, tiny, skipped, failed, slipped, open), with a test
- [x] 1.2 `lib/goalPlanActions.ts`: `setPlannedDay(taskId, choice)` writes Done, Tiny version, Skipped, Failed, Slipped or reopens the record as one undoable change, with tests

- [x] 1.3 `internal/habits`: logging a day with an open planned check-in writes that check-in (Go test)

## 2. Interface

- [x] 2.1 `app/goals/planCheckIn.tsx`: the check-in's mark, its status word and its menu items (Done, Tiny version, Skipped, Failed, Note…), shared by the goal's plan and the Plan tab
- [x] 2.2 Goal plan and Plan tab rows: the mark, the words, the menu items, right-click opening the menu, and the day's note host
- [x] 2.3 Tests: a check-in failed elsewhere shows its mark and "Failed"; right-click, Failed, Undo; Note… opens the day's note
- [ ] 2.4 Shots at 1280 and 390 px, light and dark; changelog fragment and fork/CHANGES.md row
