## Context
Native list rows carry their menu as `ShellRowAction`s built in web code; each sends a `task` intent that `runTaskIntent` runs. Start focus already exists in the web menus as `startFocusOn` (focus-everywhere D2). Flowtime already carries a session across tasks (`leaveSession` → `carrySession`), and `useTaskGone` ends the session when its task is completed anywhere.

## Goals / Non-Goals
**Goals:** Start focus from the phone's row menu without an app update. Flowtime keeps counting after the last task of today's focus while the person chooses the next.
**Non-Goals:** A native Focus screen. Changing Pomodoro or Countdown. Completions from another device or another screen while Flowtime runs (they still end the session).

## Decisions
**D1. A `focus` task action.** `rowActions(task, focus)` adds `{ id: 'focus', label: 'Start focus', icon: 'clock' }` after Complete for an open task when `focus` is true. `RowInput.focus` is a per-task check (`useTaskFeature(task, 'focus')`), so All workspaces follows each task's own workspace, as the web menu does (workspace-feature-switches D4). Read-only rows already carry no actions. `runTaskIntent` answers `focus` for exactly one known open task by calling `IntentContext.startFocus`, which the host wires to `startFocusOn`: the web Focus screen opens as any navigation does, and the shell's `navigated` event tells it the route is not a native list, so it steps aside. The action is not in the shells' leaving list, so the row stays put. Alternative considered: opening the task's page with a Focus button; rejected, one more tap than the menu's purpose.

**D2. The Complete waits on the picker.** On the Focus screen's Complete, when the session is Flowtime in a run and today's focus has no next task, the screen opens the picker and completes nothing yet: completing would stop the task's running time entry (`trackingStops`), pausing the session. The held task sits in a ref, so the picker's close that follows a pick cannot finish it twice. A pick calls `leaveSession` (the carry ends the old entry and starts one on the new task), then completes the task with Undo. Closing the picker, or leaving the screen, calls `completeSession(task, null)` (the done state), then completes the task. Either step touches the session only while it is still on the held task (`readFocus`): another device may have moved it. Nothing is synced or stored for the hold. Alternatives considered: completing at once and holding `useTaskGone` off (the entry stopped, a repeating task's rollover read as Undo); a synced `choosing` phase in `focus_run` (a schema change for a picker open on one screen).

## Risks / Trade-offs
- The task shows as open while the picker is open: it is completed once the person chooses or closes.
- A reload while the picker is open loses the hold: the task stays open and the session runs on it. Acceptable.
- Native shells cannot be run here (no simulator in this session); the native path is covered by the web intent test and the contract.
