## Why

The owner asked that, wherever subtasks are listed, ticked ones drop out of the way and the steps that cannot be done yet do not crowd the one that can.

## What Changes

- A task's Subtasks (the task panel, the task page, the phone task page and a list row's details) list open subtasks first, in their order. Completed ones fall to the bottom, most recently completed first, and are hidden behind **Show completed** with their count. **Hide completed** folds them again.
- With **One at a time** on, only the current step is listed; the steps that wait for it fold behind **Show later** with their count, and show dimmed with "After <step>" once opened.
- Both choices are off by default and kept on the device, across tabs.
- The heading's count, bar and percentage still count every subtask.

## Capabilities

### New Capabilities

### Modified Capabilities
- `subtasks`: folded subtasks.

## Impact

- `web/src/app/task-detail/Subtasks.tsx`, its tests, the "Notes, subtasks and dependencies" guide.
