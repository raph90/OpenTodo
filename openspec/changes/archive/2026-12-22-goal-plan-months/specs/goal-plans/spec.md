# Spec Delta

## MODIFIED Requirements

### Requirement: Goal plan
A goal with an end date SHALL have a Plan section on its page, below its progress figures and its chart. The plan SHALL list one foldable week from the week of its earliest planned item or this week, whichever is earlier (the end date's week once the goal has ended), to the week holding the end date, by the user's week start, numbered from the plan's first week. Each week header SHALL read its number, its dates, and kept of counted with its score. When the weeks start in more than one month, each month's weeks SHALL sit under a heading naming the month and year, with the month's kept of counted and score once anything in it counts; a week belongs to the month it starts in. The current week SHALL be open, and the fold state SHALL be remembered on the device. Under an open week every day SHALL be listed, empty days included. Items planned after the end date's week SHALL be listed in an "After the end date" group, and items with the plan tag but no due date in a "No day" group. A goal without an end date SHALL show no Plan section.

#### Scenario: Weeks to the end date
- **WHEN** a goal ends four weeks from today and nothing is planned
- **THEN** its page shows its chart, then Plan with four or five weeks, this week open with its seven days, and no score

#### Scenario: Months over a longer plan
- **WHEN** a goal ends eleven weeks from today
- **THEN** its weeks are grouped under a heading for each month they start in, in order

#### Scenario: One month
- **WHEN** every week of the plan starts in the same month
- **THEN** the plan shows no month heading

#### Scenario: No end date
- **WHEN** a goal has no end date
- **THEN** its page shows no Plan section
