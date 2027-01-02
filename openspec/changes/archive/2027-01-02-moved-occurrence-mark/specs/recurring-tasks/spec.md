## ADDED Requirements

### Requirement: A moved occurrence says where it came from
An occurrence record (a task with `series_id` and `occurrence_date`) whose due date is not its occurrence date SHALL show a tinted pill reading "from" and the occurrence date, a short weekday with the day and month ("from Sat 26 Dec", the year added outside the current year), after its title: on a list row on desktop and phone, on the calendar's date-only row and timed block, and in the phone calendar's Week agenda. On a list row the pill SHALL take the place of the repeat icon. Its accessible name SHALL be "moved from" and the occurrence date with the full weekday and month. The series, a task without `series_id`, and a record due on its occurrence date SHALL show no pill.

#### Scenario: Last week's occurrence moved to today
- **WHEN** the "every saturday" series is due today, Saturday 2 January, and the record of Saturday 26 December was moved to today
- **THEN** Today lists both, the record with "from Sat 26 Dec" after its title and the series with its repeat icon

#### Scenario: A record still on its own date
- **WHEN** a record of Saturday 26 December is still due on 26 December, with a new time
- **THEN** it shows no pill

#### Scenario: In the calendar
- **WHEN** the moved record has a time today
- **THEN** its block in Day and Week shows the pill after its title, and phone Week lists it with the pill
