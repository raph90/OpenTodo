## Why

Tasks that count towards an activity are linked with `&name` in quick add, which means remembering the token and the activity's exact name. The owner plans such tasks from the Activities tab and wants one click from an activity to a new task already linked to it.

## What Changes

- Each row of the Activities table gets a Schedule a task button (a calendar) just before its +.
- It opens the quick-add sheet (the panel on a wide screen, the bottom sheet on a phone) with a set chip naming the activity. The task starts with no date; the person types its title, date and anything else as usual.
- Saving links the new task to the activity, as `&name` does. The chip's × saves the task without the link; an `&name` typed in the line wins over the chip.

## Out of scope

- The same button on an activity's own page or in the planning list.
- Linking an existing task from the row.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: scheduling a linked task from an activity's row.

## Impact

Web only: `ActivitiesTab.tsx` (the button), `QuickAddSheet.tsx` (a request may name an activity), `QuickAdd.tsx` and `quickadd/SheetBar.tsx` (the set activity chip). No op, REST or MCP change: the link is the existing task-to-activity effect written by quick add.
