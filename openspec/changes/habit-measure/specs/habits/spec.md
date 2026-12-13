# Spec Delta

## ADDED Requirements

### Requirement: Measured habits
A habit SHALL have the additive field `habit_measure` (true or false, false by default), using the existing `habit_unit` for its unit. A measured habit SHALL be kept by a check-in exactly as a habit without a measure is, and SHALL record one optional number a day as `habit_value` on that day's occurrence record (an additive nullable number, not content, null by default). A day's value SHALL exist only while the day has a record: taking back the check-in, clearing the day, or undoing the check-in SHALL remove the value with it. Values SHALL be decimal numbers, editable offline, and SHALL converge per day by last writer wins. A habit with a daily amount SHALL NOT be measured; the habit form SHALL offer **Log a number at check-in**, with its unit, only while the habit has no daily target, and SHALL hide the daily target while it is on.

#### Scenario: Measure a habit
- **WHEN** a person creates "Read in bed" with Measure on and the unit "pages"
- **THEN** checking it in keeps the day exactly as before, and the habit can record a number of pages for that day

#### Scenario: Taking back removes the value
- **WHEN** "Read in bed" was checked in today with 32 pages and the person takes back today's check-in
- **THEN** today has no record and no value, and Undo restores both

#### Scenario: Two devices set the same day
- **WHEN** a phone records 32 pages for a day offline and a laptop later records 30 for the same day, and both sync
- **THEN** both devices show 30 for that day

### Requirement: The number after a check-in
While Habits is on, checking in a measured habit from the Habits screen, the Today strip or its page SHALL open the "How did it go?" line in place with a number field named for the habit's unit ("Pages") before the note, under the same rules as "Check-in notes": focus SHALL stay where it was until the person presses Tab or taps the field, the check-in SHALL already be written, Enter SHALL save the number (and the note, if typed) as that day's record in their own batch with one Undo that keeps the check-in, and Escape or leaving the line SHALL write nothing. A check-in with no number SHALL leave the day's value empty. It SHALL work offline.

#### Scenario: Log pages after checking in
- **WHEN** a person taps "Read in bed" on the Today strip, then types 32 in the Pages field and presses Enter
- **THEN** the day is kept with a value of 32, and Undo removes the 32 but keeps the check-in

#### Scenario: Ignore the number
- **WHEN** a person checks in "Read in bed" and moves on without typing
- **THEN** the day is kept with no value

### Requirement: Values on past days
While Habits is on, a measured habit's month history SHALL show each kept day's value in place of its check and name it with the day, and the day's menu SHALL offer **Value and note…**, whose dialog has a number field above the day's note to add, change or clear the value; for a day without a record it SHALL first ask for the day's state, as Note does. Each change SHALL be one batch with one Undo and SHALL work offline.

#### Scenario: Fill in yesterday
- **WHEN** a person opens Value and note on yesterday, which was kept without a number, and enters 18
- **THEN** yesterday shows 18 pages in the month history on every device after sync

### Requirement: Values in tools and routes
`list_habits`, `get_habit`, `GET /api/v1/habits` and `GET /api/v1/habits/{id}` SHALL carry `measure` and, per day, `value` when the day has one. `log_habit` and `POST /api/v1/habits/{id}/log` SHALL accept `value` for a measured habit: alone it SHALL keep the day (as `state: done`) and set its value; with `state` done or tiny it SHALL set both; it SHALL be refused with 400 `invalid_input` naming `value` for a habit without a measure, together with `amount` or `set_amount`, or with `state` skipped or clear, and nothing SHALL be written. `create_tasks` and `update_tasks` SHALL accept `habit_measure`, and SHALL refuse it with `invalid_input` on a habit with a daily amount; a habit with a daily amount SHALL never be treated as measured, whatever its stored `habit_measure`. The routes SHALL require authentication as before.

#### Scenario: Shortcut logs pages
- **WHEN** an authenticated shortcut posts `{"value": 25}` to the log route of "Read in bed", which is not kept today
- **THEN** today is kept with a value of 25 and the response's day carries `value: 25`

#### Scenario: Value on a habit without a measure
- **WHEN** an authenticated client posts `{"value": 3}` to the log route of a habit without a measure
- **THEN** the server answers 400 `invalid_input` naming `value` and writes nothing

#### Scenario: Unauthenticated
- **WHEN** the log route is called with a value and no credentials
- **THEN** the server answers 401 and writes nothing
