## MODIFIED Requirements

### Requirement: Activities as a table
The Activities tab SHALL list activities as a table, in each group and in search results, with one row per activity and these columns: the activity (its tile, name and usual serving), its total today, this week (by the user's week start) and this month, a trend line of its weekly totals over the last eight weeks, its labels, and what it moves (its effects). The row SHALL end with Start or Stop tracking while time tracking is on, then Schedule a task, then its +.

- Activating the name SHALL open the activity's page; the + and a long press, right-click or the context-menu key SHALL log as before.
- A period with nothing logged SHALL read as a dash, today included.
- Grouped, the column names SHALL stand once above the groups and stay in view under the page's header while the list scrolls, their rule inset like the rows, whenever the rows show their totals; each group's heading SHALL give its count. Totals SHALL be aligned to the end of their columns.
- As the table narrows the columns SHALL drop from the end, effects first, then labels, trend, month and week. Effects SHALL then show under the name. On a phone a row SHALL show only the activity's tile and name, wrapping rather than cut, its effects under it, and a menu at its end with Log its usual serving, Log an amount…, Start or Stop tracking while time tracking is on, and Schedule a task; the column names SHALL not show.

#### Scenario: The columns
- **WHEN** Run (km, label Sport) has 2 km today, 3 km earlier this week, 4 km earlier this month and 5 km last month
- **THEN** its row reads 2 km today, 5 km this week and 9 km this month, with a trend line and the Sport label, and its last control is +

#### Scenario: Nothing logged today
- **WHEN** Swim has nothing logged today
- **THEN** its Today cell reads a dash, like an empty week or month

#### Scenario: Column names in each section
- **WHEN** activities are grouped by section
- **THEN** each section shows its heading, then the column names, then its rows

#### Scenario: On a phone
- **WHEN** the owner opens Activities on a phone
- **THEN** each row shows the tile and the whole name, wrapping, with its effects under it, and a menu at its end that logs the usual serving, asks for an amount and schedules a task
