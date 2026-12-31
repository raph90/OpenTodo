## ADDED Requirements

### Requirement: Action cards in saved views and dashboards
The owner SHALL be able to add, reorder, change and remove individual activity and habit cards in either editor. The ordered `cards` references SHALL sync offline as one field independent of the query and up to six dashboard panels. An existing activity panel SHALL open details by default and support an explicit logging override without another panel. Details SHALL remain available separately. Unavailable targets SHALL show no name, value or target action. Logging SHALL use the activity dialog. Habit actions SHALL use normal check-in and Undo for the displayed eligible date, independent of any activity date.

#### Scenario: A full dashboard
- **WHEN** eight activity cards and one habit card are added to a dashboard with six panels
- **THEN** all nine cards and all six panels remain available in their saved order

#### Scenario: An unavailable item
- **WHEN** a target is deleted or access is lost
- **THEN** its card can be removed without opening the target or displaying its data

### Requirement: Cards instead of a task filter
The app and REST SHALL accept a missing or blank query when a list has cards. MCP `create_view` SHALL keep its required v1 `query` argument and accept an empty string for cards alone. A nonblank query SHALL still parse. A list without a filter SHALL match zero tasks, with no warning. Cards SHALL NOT affect filtered task counts. Export SHALL preserve the references.

#### Scenario: Remove the last card
- **WHEN** the last card would be removed from a saved list without a query
- **THEN** the edit is refused until a valid query or another card is supplied

#### Scenario: A filter has no results
- **WHEN** no tasks match the query of a saved view with cards
- **THEN** the cards remain available and the task count is zero
