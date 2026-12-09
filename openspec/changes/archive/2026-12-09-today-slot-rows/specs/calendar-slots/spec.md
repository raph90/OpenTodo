## ADDED Requirements

### Requirement: Slot rows in Today and Upcoming
While Today or Upcoming follows the clock (grouped by day or time of day and ordered by Due date ascending), each slot of a listed day SHALL be one row at its start, showing the stack icon, the slot's name, its time range and its progress (done of its shown tasks), and the tasks the slot shows SHALL be listed directly under it, indented one step, in the slot's order and without a time of their own; a completed task SHALL be listed under it only while the list still shows it in that day's group, after the open ones. With day parts on, the slot's row and its tasks SHALL be in the group of the slot's start. The slot row SHALL fold its tasks away, per device, starting open, and SHALL open the slot's details. The tasks SHALL stay task rows for selection, bulk actions, counts and the Today limit; the slot row SHALL not be selectable. Any other layout SHALL list a slot's tasks as separate rows, as before. Nothing SHALL be stored to draw the slot row.

#### Scenario: A slot is one row with its tasks under it
- **WHEN** today has a 16:00–16:45 slot "Admin" showing five tasks, two of them done, and Today follows the clock
- **THEN** Today shows one row "Admin 16:00–16:45 2 of 5" at 16:00, and the three open tasks under it, indented, in the slot's order

#### Scenario: Day parts
- **WHEN** day parts are on, a 16:00 slot holds a task whose own part is This Evening
- **THEN** the task is listed under the slot's row in Afternoon

#### Scenario: Folding
- **WHEN** the slot row is folded
- **THEN** its tasks are hidden, the group's count is unchanged, and the slot is still folded after reopening Today on this device

#### Scenario: Other layouts
- **WHEN** Today is in manual order
- **THEN** there is no slot row, and the slot's tasks are separate rows showing the slot's start in their time column

#### Scenario: An empty slot
- **WHEN** a slot of today shows no task in Today
- **THEN** its row is still listed at its start, with "0 of 0"

### Requirement: Fill a slot from the list
While a slot row is shown, a task dragged onto the slot row SHALL join the slot at its end, as adding a task to the slot does; a task of the slot dragged within the slot's rows SHALL change its place in the slot; a task of the slot dragged out of the slot's rows SHALL leave the slot, keeping its date; and a task that is not the slot's, dropped between the slot's rows, SHALL join the slot at that place. Each drag SHALL be one action with Undo.

#### Scenario: Drop onto the slot row
- **WHEN** an untimed task of today is dragged onto the "Admin" slot row
- **THEN** the task is the slot's last task and is listed under the slot row

#### Scenario: Reorder within the slot
- **WHEN** the slot's third task is dragged above its first
- **THEN** the slot lists it first, in Today and on the calendar block

#### Scenario: Drag out of the slot
- **WHEN** a task of the slot is dragged to Any time
- **THEN** it leaves the slot, keeps today's date, and is listed among Any time's tasks
