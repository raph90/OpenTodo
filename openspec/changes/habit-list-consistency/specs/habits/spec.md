# Spec Delta

## ADDED Requirements

### Requirement: Filter habit display and drop cues
Saved and draft filter lists SHALL respect Estimate, Project and Workspace settings for local habit rows and preview the drop destination and nesting depth like other rows.

#### Scenario: A project group includes a habit without children
- **WHEN** a person drags a task to nest under that habit with Estimate off
- **THEN** the row hides its estimate and previews the parent and depth before release

### Requirement: Upcoming counts represented entries once
Upcoming SHALL exclude represented habit entries from the Today limit before applying duration or query filters. This calculation SHALL work offline from local rows and converge as those rows sync.

#### Scenario: A moved entry would fill the last slot
- **WHEN** a moved entry due today is already represented by its habit and would displace another task into Waiting
- **THEN** that task keeps its slot even if the user later filters the list

### Requirement: Viewer order in Upcoming
Viewers SHALL be able to reorder eligible habits in their personal day order offline and converge through existing personal order operations after sync.

#### Scenario: A shared habit belongs to the personal day order
- **WHEN** a viewer moves the habit within their day
- **THEN** the personal order changes but the viewer cannot change the shared date or project

### Requirement: Upcoming habit keyboard focus
Upcoming SHALL highlight the habit targeted by keyboard navigation and mark it as current for assistive technology.

#### Scenario: Move past a habit
- **WHEN** the keyboard selection moves from a habit to the next task
- **THEN** the highlight and current state move with it

### Requirement: Phone summary marks
The phone's Today summary SHALL use each displayed habit's outcome for today, computed offline from local records and converging with the deck after sync.

#### Scenario: A skipped habit and a failed habit
- **WHEN** the phone shows both marks
- **THEN** the skipped habit shows a dash and the failed habit shows a cross, neither counted as kept

### Requirement: Amount goal and moved entries
Reaching today's amount goal SHALL clear the habit's other open entries due today in the same undoable operation batch as the check-in. This SHALL work offline and converge through the existing task and tally operations after sync.

#### Scenario: Add in two steps
- **WHEN** a partial addition is followed by one reaching the goal
- **THEN** only the second addition clears today's moved entries and neither affects future entries
- **AND** one Undo restores today's entries and the partial amount
