## MODIFIED Requirements

### Requirement: From this time sector
A task of a linked project or label with a time sector, no due date and no start date, SHALL show in a "From this time sector" group under its period's heading when the period overlaps the goal's dates: a week's under that week, a month's under that month, and a quarter's under the first month of the quarter inside the goal's dates, marked with the quarter. Dragging it onto a day of its period SHALL set its due date, which replaces its sector as any do date does (time-sectors), as one undoable change. While it or an empty circle is dragged, the folded weeks of its period SHALL open, on the goal page and on the Plan tab, and when the drag ends they SHALL fold back, except the week it was dropped in. A task with a due date and a sector SHALL show on its due date only.

#### Scenario: A week's task
- **WHEN** a linked label's task "Write the speech" is in the sector of next week with no dates
- **THEN** next week's heading shows it under From this time sector, and dragging it onto Tuesday makes it due on Tuesday, shown on that day

#### Scenario: A quarter's task
- **WHEN** a linked project's task is in the sector 2027-Q1 with no dates and the goal runs from February
- **THEN** it shows under February, marked Q1

#### Scenario: A month's task onto a folded week
- **WHEN** the user drags a task of this month's sector while only this week is open
- **THEN** the month's other weeks open while it drags, and dropping it on a day three weeks ahead makes it due that day, shown with its week left open
