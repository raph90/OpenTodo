## 1. Model

- [x] 1.1 `lib/slotRows.ts`: `placeSlotRows(groups, slotsByDay, o)` gathers a slot's rows in the slot's order (subtasks with them), marks them `slot`, and adds a `slot` day entry anchored before them or by its start (D2); unit tests: order, done last, day parts, an empty slot, a filtered task, other layouts untouched.
- [x] 1.2 `DayEntry` gets `kind: 'slot'` (`SlotView`, time, end); `entryPart` and `compareEntries` place it by its start.
- [x] 1.3 Today (`useTodayTimeline`) and Upcoming run `placeSlotRows` while they follow the clock (D1).

## 2. Drawing

- [x] 2.1 The slot row (`DayEntryRow`): chevron, stack icon, name, range, progress, divider and grid; phone anatomy in the phone screens; opens `SlotDetails` (D3).
- [x] 2.2 Slot task rows: `data-in-slot` indent, empty time column (D3).
- [x] 2.3 Folding by `slot:<id>` in the collapse set (D4).

## 3. Drags

- [x] 3.1 Resolver for the three slot drops ahead of the group drop (D5), pure and tested.
- [x] 3.2 Writers: `addTaskToSlot`, a `task_ids` reorder, `takeOutOfSlot`, each one Undo.

## 4. Wrap-up

- [x] 4.1 Component tests for Today and Upcoming (desktop and phone), folding and each drag.
- [x] 4.2 `docs/slots.md`, `fork/CHANGES.md`; i18n for any new strings; bundle budget.
