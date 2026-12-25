# Proposal

## Why

Selecting several items on a phone takes a trip through a menu or a hold. A short right swipe can select the first row and expose the existing bulk controls in one motion.

## What Changes

- Short right swipes select in every mobile list with multi-select, including tasks, subtasks, notes, projects and activities. Long left swipes still open Schedule on tasks and subtasks. Tap further rows to change the selection.
- Keep Edit and Schedule in the row menu. Keep long right swipe completion and Undo.
- Exclude boards, calendars, review decks, pointer gestures on desktop.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `task-list-presentation` changes the short right action, feedback and title editing gesture.
- `bulk-actions` permits a deliberate swipe to start selection.
- `native-surfaces` aligns native task lists.
- `undo-history` retains Undo after long-swipe scheduling.

## Impact

Extends the native-today-android ROADMAP.md work and the web list. No sync, environment or dependency changes.
