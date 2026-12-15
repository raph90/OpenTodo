# Spec Delta

## REMOVED Requirements

### Requirement: Open a task's action menu with a touch hold
**Reason**: On a phone the row body's long press now starts selection instead of opening the menu (hold-to-select).
**Migration**: "Open a task's action menu with a touch hold, or select on a phone" carries the requirement with the phone's hold as selection; every other scenario is kept.

## ADDED Requirements

### Requirement: Open a task's action menu with a touch hold, or select on a phone
Holding a task row still for the hold interval (350 ms) SHALL arm the gesture — the row shows held feedback while the hold counts — and releasing without moving SHALL open the same actions menu at the finger: the same items, pickers, review step and Undo, and the same ticked-selection rule as the right-click, without changing the current selection. This SHALL hold where a fine pointer is the primary one. Where a coarse pointer is the primary one (a phone, or a tablet used as one), the row body's long press SHALL instead start selection on a row that can be ticked (bulk-actions), and SHALL NOT open the menu; the selection bar then carries the row's actions. This SHALL hold on every task list, the Filter results and saved views included. A row that cannot be ticked (a contextual or read-only row) and a row that draws its own menu (a project's habit row) SHALL keep the menu there too. On a list whose drag carries ticked rows together (drag-ticked-together), a drag that follows the hold SHALL carry the selection the hold made, the held row included; a saved view's own order moves the dragged row alone, as it does for a ticked row dragged with a pointer. Moving before the hold completes SHALL be a scroll and SHALL NOT open anything; moving after it SHALL end the hold as the drag itself, with no menu. The gesture SHALL work on every row that answers a right-click, a press shorter than the hold SHALL keep the row's ordinary tap behaviour, and the browser's own context menu SHALL NOT appear over the row.

#### Scenario: Hold still and lift — the menu opens at the finger
- **WHEN** the user presses a row in a list on a touch screen, holds still past the hold interval and lifts without moving
- **THEN** the row's actions menu opens anchored where the finger was, acting on the ticked selection when the row is ticked and on the row's task otherwise, and the row's held feedback is cleared

#### Scenario: Hold and then move drags instead
- **WHEN** the user presses a row, holds past the interval and then moves the finger
- **THEN** the drag lifts with its usual feedback, no menu opens, and releasing completes the drop as it does today

#### Scenario: A move before the hold is a scroll
- **WHEN** the user presses a row and moves further than the drag threshold before the hold interval elapses
- **THEN** the hold ends without feedback and without a menu, and the page scrolls under the finger

#### Scenario: A short press is still a tap
- **WHEN** the user taps a row and releases before the hold interval elapses
- **THEN** the row behaves exactly as it does today (the tap opens or selects it), with no menu

#### Scenario: On a phone the long press ticks, never opens a menu
- **WHEN** a user on a phone holds a row's grip, or the row's body, still past the hold interval and lifts
- **THEN** no menu opens, and the row is ticked with the selection bar shown (bulk-actions)

#### Scenario: On a phone a project's habit row keeps its menu
- **WHEN** a user on a phone holds a habit's row in a project list still past the hold interval and lifts
- **THEN** the habit's own menu opens and the row is not ticked
