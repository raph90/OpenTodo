## Context
Native list rows carry their menu as `ShellRowAction`s built in web code; each sends a `task` intent that `runTaskIntent` runs. Start focus already exists in the web menus as `startFocusOn` (focus-everywhere D2). Flowtime already carries a session across tasks (`leaveSession` → `carrySession`), and `useTaskGone` ends the session when its task is completed anywhere.

## Goals / Non-Goals
**Goals:** Start focus from the phone's row menu without an app update. Flowtime keeps counting after the last task of today's focus while the person chooses the next.
**Non-Goals:** A native Focus screen. Changing Pomodoro or Countdown. Completions from another device or another screen while Flowtime runs (they still end the session).

## Decisions
**D1. A `focus` task action.** `rowActions(task, focus)` adds `{ id: 'focus', label: 'Start focus', icon: 'clock' }` after Complete for an open task when `focus` is true. `RowInput.focus` is a per-task check (`useTaskFeature(task, 'focus')`), so All workspaces follows each task's own workspace, as the web menu does (workspace-feature-switches D4). Read-only rows already carry no actions. `runTaskIntent` answers `focus` for exactly one known open task by calling `IntentContext.startFocus`, which the host wires to `startFocusOn`: the web Focus screen opens as any navigation does, and the shell's `navigated` event tells it the route is not a native list, so it steps aside. The action is not in the shells' leaving list, so the row stays put. Alternative considered: opening the task's page with a Focus button; rejected, one more tap than the menu's purpose.

**D2. A local hold while the picker chooses.** On the Focus screen's Complete, when the session is Flowtime in a run and today's focus has no next task, the screen completes the task with Undo but does not end the session: it marks the session's task as held (`holdForPick(taskId)` in `lib/focus/session.ts`, device-local), and opens the picker. `useTaskGone` skips a held task. Picking a task calls `leaveSession`, which carries the session (`carrySession`); closing the picker releases the hold and, if the task is still completed (no Undo meanwhile), calls `completeSession(task, null)`, which ends it with the done state as before. The hold is not synced: another device sees the task completed and ends its own view locally, then follows the carried session when it syncs. Alternative considered: a synced `choosing` phase in `focus_run`; rejected, the schema change buys nothing for a picker that is open on one screen.

## Risks / Trade-offs
- The running time entry stays on the completed task while the picker is open: the time is counted, which is the point of Flowtime.
- A reload while the picker is open loses the hold: `useTaskGone` then ends the session as before. Acceptable.
- Native shells cannot be run here (no simulator in this session); the native path is covered by the web intent test and the contract.
