## ADDED Requirements

### Requirement: Project card totals and order
Project cards SHALL include deferred and Someday work in progress across the project and its children. Area counts SHALL include only active work. The next task SHALL follow due order in the viewer's zone, then list order, including for undated ties. Cards work offline and converge with synced tasks and positions.

#### Scenario: Deferred child
- **WHEN** one task is done and a child project has one deferred task
- **THEN** the project shows 1 of 2

#### Scenario: Different zones
- **WHEN** two tasks are due on December 19 at noon UTC and 10:00 in New York
- **THEN** the card shows the UTC task first

#### Scenario: Reorder undated tasks
- **WHEN** the user moves the second undated task above the first
- **THEN** the card names the moved task regardless of identifier order

### Requirement: Tablet calendar opening preference
Day, Week, Month and Plan SHALL use the same tablet default as lists offline and after preferences converge through sync. An explicit choice SHALL take precedence.

#### Scenario: Touch tablet
- **WHEN** a person opens a task on an 1180 px touch tablet without a preference
- **THEN** the task floats over the calendar, whereas choosing page explicitly opens the page
