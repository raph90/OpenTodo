## ADDED Requirements

### Requirement: Sub-projects on the timeline
A project's timeline layout SHALL open with a Sub-projects group when the project has live, unarchived sub-projects, in place of the plain sub-project list. Each sub-project SHALL be a row with a bar from its start to its deadline. A sub-project without dates SHALL wait under Unscheduled with the undated tasks. Dragging a bar, its edges, the arrows and Shift with the arrows SHALL change the sub-project's start and deadline as they change a task's. Dropping an undated sub-project on a day SHALL set that day as its deadline. Every such change SHALL follow the project-dates rule: one that would put a sub-project outside its parent's dates, or leave out one of its own sub-projects, SHALL be refused with the rule's message and SHALL change nothing. Opening a sub-project's row, by a click or by Enter, SHALL go to that project, and j and k SHALL move the selection through the sub-projects and the tasks in the order drawn. A sub-project's bar SHALL be movable only when the person's role on that sub-project allows changing its fields, whatever their permission on the parent's tasks. When the parent has dates, its range SHALL be drawn behind the rows, a missing end running to the edge of the visible range. A sub-project whose stored dates sit outside its parent's (a clash sync kept) SHALL carry a mark on its row naming it as outside the parent project's dates, and its dates SHALL NOT be changed.

#### Scenario: A roadmap of sub-projects
- **WHEN** Launch runs from 1 November to 31 December, its sub-project Site from 5 to 20 November, and Ads has no dates, and the owner opens Launch's timeline
- **THEN** Sub-projects lists Site with a bar from 5 to 20 November, and Ads waits under Unscheduled

#### Scenario: Moving a sub-project
- **WHEN** the owner selects Site and presses the right arrow
- **THEN** Site runs from 6 to 21 November

#### Scenario: A move past the parent
- **WHEN** Site's deadline is 31 December and the owner presses Shift and the right arrow
- **THEN** the move is refused with the parent's range, and Site's deadline stays 31 December
