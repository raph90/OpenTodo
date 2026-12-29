## ADDED Requirements

### Requirement: A plan's kept share as a pie

Each percentage of a goal's plan (the whole plan, a month, a week) SHALL have a pie of the kept share before it, and each tally of the Plan tab (the period, a goal, a week) SHALL have one once anything is counted. The pie is decorative; the number beside it is the value.

#### Scenario: A week's pie

- **GIVEN** a week of a goal's plan with 2 of 6 check-ins kept
- **WHEN** the plan is shown
- **THEN** the week's heading reads "2 of 6 · 33%" with a pie a third filled before 33%

#### Scenario: The Plan tab's tally

- **GIVEN** a period with 2 of 6 kept and 3 to go
- **WHEN** the Plan tab shows it
- **THEN** the tally "2 of 6 kept · 3 to go" has a pie a third filled before it

### Requirement: A check-in's note on its row

A habit check-in on a goal's plan or the Plan tab SHALL show its day's note under its title, as plain text on one line; a record holding only the habit's own description shows none.

#### Scenario: A failed day with a note

- **GIVEN** Gym planned today, failed, with the note "Knee **sore**, rested"
- **WHEN** the goal's plan is shown
- **THEN** Gym's row shows "Knee sore, rested" under its title
