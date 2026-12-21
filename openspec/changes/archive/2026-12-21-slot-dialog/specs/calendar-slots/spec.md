## ADDED Requirements

### Requirement: A slot opened whole
Double-clicking a slot on the Day or Week grid, or choosing Open slot in its popover, SHALL open the slot in a dialog. The dialog SHALL show the slot's time and count, its note, and every task in the slot's order, with the chosen task's details beside them; the first task SHALL be chosen when it opens. Ticking tasks SHALL offer the list's bulk menu for them. Dragging a task, or Alt+↑ or Alt+↓ on it, SHALL reorder the slot as one undoable step, keeping the places of tasks the viewer does not see. The slot's note SHALL be plain text kept on the slot, a content field, and the popover SHALL show it when there is one.

#### Scenario: Reorder from the keyboard
- **WHEN** a person opens a slot holding File receipts, Pay rent and Reply to Sam and presses Alt+↓ on File receipts
- **THEN** the slot lists Pay rent, File receipts, Reply to Sam, and Undo puts File receipts first again

#### Scenario: A note for the slot
- **WHEN** a person types "Bank closes at 5" in the slot's note and leaves the field
- **THEN** the slot keeps the note, and its popover shows it

#### Scenario: Several tasks at once
- **WHEN** a person ticks two of the slot's tasks
- **THEN** Edit 2 tasks offers the list's bulk actions for those two
