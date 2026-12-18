# Spec Delta

## MODIFIED Requirements

### Requirement: Habits in lists and the detail panel
A habit SHALL be an ordinary row in Upcoming, its project and saved views (except as specified below for filter lists), with a streak chip next to the repeat indicator, and in Today as specified in "Habits strip in Today". While Habits is off, the chip SHALL not be shown. While Habits is not on, the detail panel SHALL show the habit switch, the current and best streak, the month history and the existing Skip control together under the repeat rule, all reachable with the keyboard; while Habits is on, a habit series SHALL open its habit page instead (see "Habit page"), and the task page reached through Open as a task SHALL show the same habit section with the measure and strength, the tiny version, the anchor and Graduate. The Habits screen is the built-in view of habits; the `habit` filter keyword still lists habits.

While Habits is on, list results on “New view” and in saved filters SHALL show a matching open habit in the active workspace as its project habit row in each group it belongs to. Only records of such a habit SHALL be left out. Results from another workspace SHALL retain their task controls. The list SHALL preserve permissions, grouping, sort order, keyboard navigation and selection. Check-ins SHALL use the same logical day and permissions as in projects, work offline and converge through the same operations after sync. Boards and filters with Habits off SHALL retain ordinary task rows and records.

#### Scenario: Streak chip
- **WHEN** Upcoming lists a habit with a streak of 12
- **THEN** its row shows the repeat indicator and a chip reading 12 with an accessible name "12-day streak"

#### Scenario: Habits view from a query
- **WHEN** the user saves the query `habit` as a view named "Habits"
- **THEN** the view lists every open habit, with its streak chip

#### Scenario: No chip while off
- **WHEN** Habits is off and a project lists a habit
- **THEN** its row shows the repeat indicator and no streak chip

#### Scenario: A habit and its moved entry match
- **WHEN** a filter lists an open habit and an entry moved to tomorrow
- **THEN** the list shows the habit once with its habit menu and check button, and checking in records today

#### Scenario: Only the entry matches
- **WHEN** tomorrow's filter matches the moved entry but not its series
- **THEN** the entry remains a task row for tomorrow

#### Scenario: Selection and permissions
- **WHEN** a user Ctrl-clicks an editable habit in a filter list
- **THEN** the list selects the series as a task without checking it in and omits hidden records from Select All
- **AND** a viewer cannot check in a habit in a shared project
