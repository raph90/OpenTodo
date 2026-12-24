## 1. Start focus in the native row menu
- [x] 1.1 `rowActions(task, focus)` adds Start focus for an open task; `RowInput.focus` from `useTaskFeature` in `useListView` and `useTodayView`
- [x] 1.2 `runTaskIntent` answers `focus` for one open task through `IntentContext.startFocus`; `ShellChannelHost` wires it to `startFocusOn`
- [x] 1.3 Contract: the `action` description names `focus`; regenerate the bridge files
- [x] 1.4 Tests: the row action (on, off for the workspace, done task), the intent (starts focus, refuses two ids and a done task)

## 2. Flowtime keeps counting after the last task
- [x] 2.1 `holdForPick`/`released` in `lib/focus/session.ts`; `useTaskGone` skips a held task
- [x] 2.2 Focus screen Complete: Flowtime in a run with no next task completes the task, holds, opens the picker; a pick carries; closing ends with the done state when the task is still completed
- [x] 2.3 Tests: the count goes on and the picker opens; a pick carries the session; closing shows the done state; Pomodoro unchanged

## 3. Ship
- [x] 3.1 Changelog fragment, `fork/CHANGES.md` row, `make docs`, gates
