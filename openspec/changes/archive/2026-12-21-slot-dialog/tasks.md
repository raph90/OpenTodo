## 1. Data

- [x] 1.1 `slot.note` in the op schema; regenerate; e2ee content fields.
- [x] 1.2 `editSlot` takes a note; `reorderSlot(slot, id, before)`.

## 2. Dialog

- [x] 2.1 `SlotDialog`: time and count, note, rows with tick and open, `TaskDetail` beside.
- [x] 2.2 Reorder by drag and Alt+↑/↓; bulk menu for ticked rows.
- [x] 2.3 Double-click a slot, or Open slot in its popover; the popover shows the note.

## 3. Tests

- [x] 3.1 `slotDialog.test.tsx`: double-click opens, note saved, Alt+↓ reorders, a chosen task beside; ticks offer Edit 2 tasks; Open slot opens it.
