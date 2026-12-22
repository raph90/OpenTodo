## D1 A dialog, not the side panel

The slot opens in a large dialog with two panes: the slot (note, tasks) and the chosen task's `TaskDetail` (variant `dialog`). The side panel holds one occupant: the slot list and a task can't stand beside each other there.

## D2 The note is the slot's

`slot.note` is plain text, up to 4,000 characters, saved on blur or ⌘/Ctrl+Enter. It is a content field like the title.

## D3 Order by "before"

`reorderSlot(slot, id, before)` moves a task before another (or to the end). Ids the viewer doesn't see keep their places. Drag and Alt+arrows both name the row it lands before.

## D4 Bulk through the list's menu

Ticking rows hands their ids to `BulkActionsMenu`: the same actions, confirmations and Undo as a list selection.
