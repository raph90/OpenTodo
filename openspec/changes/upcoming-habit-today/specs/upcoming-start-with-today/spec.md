# Spec Delta

## ADDED Requirements

### Requirement: Habit check-ins for today in Upcoming

With “Start with Today” and Habits on, Upcoming SHALL show a matching open habit series due on the logical today as the same habit row used in projects. A matching record due today SHALL be omitted only when its series also matches and is due today. All other dates SHALL keep their task controls. Project permissions, selection, nesting, ordering, filters and read-only projections SHALL continue to apply. Check-ins SHALL work offline and converge through the same operations as project check-ins.

#### Scenario: Check in for today
- **WHEN** a habit is due today and a separate moved entry is due tomorrow
- **THEN** today's row offers the habit menu and check-in, while tomorrow's entry retains its task controls
- **AND** checking in records today and leaves the moved entry intact

#### Scenario: A filter matches only the entry
- **WHEN** an entry and its series are both due today but only the entry matches Upcoming's filter
- **THEN** the entry remains a task row

#### Scenario: Date takes precedence over the group
- **WHEN** a habit due tomorrow appears in the leading groups because of an earlier deadline
- **THEN** it keeps its task controls without today's check-in

#### Scenario: Selection and settings
- **WHEN** a person Ctrl-clicks today's habit title
- **THEN** the row joins the task selection without recording a check-in
- **AND** turning off Habits or “Start with Today” restores ordinary Upcoming behavior
