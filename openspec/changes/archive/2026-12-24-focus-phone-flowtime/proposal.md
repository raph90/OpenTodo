## Why
Two P0 gaps the owner found in Focus. On a phone, the native list's long-press menu has no way into Focus: the task has to be opened first. And in Flowtime, completing the last task of today's focus ends the session, though Flowtime is meant to keep counting across tasks: the count is lost exactly when the person wants to pick what comes next.

## What Changes
- The native list's row menu (iOS and Android, built by the web app's `rowActions`) offers **Start focus** for an open task the person may edit, while Focus is on for the task's workspace. It sends a new `task` intent action, `focus`, which starts focus through the same `startFocusOn` the web menus call and opens the web Focus screen. Shells pass an unknown action back as it came, so no app update is needed.
- In Flowtime, Complete with nothing after it in today's focus keeps the session counting and opens the task picker. Choosing a task carries the session to it, as Next task does, and completes the task; closing the picker without a choice ends the session with the done state and completes the task, as before.

## Capabilities
### New Capabilities
None.

### Modified Capabilities
- `native-shells`: the row menu's Start focus and the `focus` task action.
- `focus-mode`: Flowtime keeps counting after the last task of today's focus.

## Impact
- `web/src/app/surfaces/listParts.ts`, `useListView.ts`, `useTodayView.ts`: the row action, gated per task's workspace.
- `web/src/lib/intents/tasks.ts`, `web/src/app/ShellChannelHost.tsx`: the `focus` intent.
- `mobile/contract/schema/channel.json` and its generated files: the action's description only.
- `web/src/app/focus/FocusView.tsx`, `web/src/lib/focus/session.ts`, `web/src/app/focus/useFocusTimer.ts`: the Flowtime hold while the picker is open.
