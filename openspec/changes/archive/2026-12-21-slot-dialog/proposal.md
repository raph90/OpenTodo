## Why

A slot's popover is small: it lists the tasks with Take out, but you can't see a task's details beside the list, change several tasks at once, change their order, or keep a note for the slot.

## What Changes

- Double-clicking a slot on the Day or Week grid, or choosing **Open slot** in its popover, opens the slot in a dialog.
- The dialog shows the slot's time and count, a **note**, and every task in the slot's order. The chosen task's details stand beside the list; the first task is chosen when it opens.
- Ticking tasks offers the list's bulk menu (**Edit N tasks**).
- Dragging a row, or Alt+↑/↓ on it, reorders the slot as one undoable step.
- The slot gains a `note` field (op schema, additive; a content field, so encrypted with end-to-end encryption). The popover shows the note when there is one.

## Impact

- Op schema: `slot.note` (`internal/sync/ops.go`, the generated schema, the e2ee content fields).
- Web: `lib/slots.ts` (`reorderSlot`, `editSlot` note), `app/calendar/SlotDialog.tsx`, `SlotBlock`, `SlotDetails`.
