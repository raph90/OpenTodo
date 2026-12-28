## ADDED Requirements

### Requirement: Scheduling a task from an activity's row
Each row of the Activities table SHALL have a Schedule a task button just before its +. It SHALL open the quick-add sheet with a set chip naming the activity and no date. Adding a task from it SHALL link the new task to the activity, as an `&name` in the line does. The chip's × SHALL add the task without the link; an activity named with `&` in the line SHALL be linked instead of the chip's.

#### Scenario: Schedule a linked task
- **WHEN** the owner selects Schedule a task on the Run row, types "Long run saturday" and adds it
- **THEN** a task "Long run" due Saturday is created, linked to Run, so completing it logs a usual serving of Run

#### Scenario: Starts undated
- **WHEN** the owner opens it and adds "Stretch" without a date
- **THEN** the task has no date and is linked to the activity

#### Scenario: Without the link
- **WHEN** the owner removes the activity chip and adds the task
- **THEN** the task is created without a link to the activity

## MODIFIED Requirements

### Requirement: Activities as a table
The Activities tab SHALL list activities as a table, in each group and in search results, with one row per activity and these columns: the activity (its tile, name and usual serving), its total today, this week (by the user's week start) and this month, a trend line of its weekly totals over the last eight weeks, its labels, and what it moves (its effects). The row SHALL end with Start or Stop tracking while time tracking is on, then Schedule a task, then its +.

- Activating the name SHALL open the activity's page; the + and a long press, right-click or the context-menu key SHALL log as before.
- A period with nothing logged SHALL read as a dash; today's cell SHALL be empty.
- As the table narrows the columns SHALL drop from the end, effects first, then labels, trend, month and week, down to the name, today and the row's controls on a phone. Effects SHALL then show under the name. On a phone the usual serving SHALL leave the name's line, so the name keeps its room beside the row's controls.

#### Scenario: The columns
- **WHEN** Run (km, label Sport) has 2 km today, 3 km earlier this week, 4 km earlier this month and 5 km last month
- **THEN** its row reads 2 km today, 5 km this week and 9 km this month, with a trend line and the Sport label, and its last control is +

#### Scenario: On a phone
- **WHEN** the owner opens Activities on a phone
- **THEN** each row shows the name with its effects under it, today's total, and its controls, without the usual serving
