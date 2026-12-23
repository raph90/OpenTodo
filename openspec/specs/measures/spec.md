# measures Specification

## Purpose
Numbers a person tracks over time (readings, running totals, numbers OpenTodo records from tasks, and habit numbers), which goals read; their screens, and their assistant, REST and command-line surfaces.

## Requirements

### Requirement: Measures
The owner SHALL be able to create measures: numbers they track, each with a title, a unit, an icon and a direction (higher is better or lower is better).

**Kinds.** A measure SHALL be one of three kinds:
- **Read:** its value is its latest reading.
- **Counted:** its value is the sum of the amounts added since its latest set value.
- **Automatic:** OpenTodo records its readings.

**Ownership.** A measure SHALL be personal to its owner and SHALL never be shared, even when it counts a shared project's tasks.

**Offline and sync.**
- Creating, editing and deleting a measure, and recording a reading, SHALL be ops, so they work offline.
- Readings recorded on two devices SHALL both be kept once they sync.
- A measure edited on two devices SHALL converge field by field, as any entity does.
- Deleting a measure SHALL hide it and its readings, as deleting a goal does, and Undo SHALL bring both back.

#### Scenario: A read measure
- **WHEN** Body weight is read in kg and readings of 82.4 on Monday and 81.9 on Thursday are recorded
- **THEN** its value is 81.9 kg

#### Scenario: A counted measure
- **WHEN** Savings is counted in £, set to £3,000 on 1 December, then has £50 and £120 added
- **THEN** its value is £3,170

#### Scenario: Offline on two devices
- **WHEN** a phone adds £50 to Savings and a laptop adds £20 while both are offline, and both then sync
- **THEN** every device shows Savings £70 higher than before

### Requirement: Units and formats
A measure SHALL have a unit, written by the owner (kg, km, £, kcal, h, steps), and a format.

**Formats:**
- **Number,** with 0 to 3 decimal places (default 1). Values SHALL be stored exactly as entered, and shown rounded to the measure's places.
- **Duration.** Values SHALL be entered and shown in hours and minutes, as task estimates are. `1:30`, `1h 30m`, `90m` and `1.5h` SHALL all read as 90 minutes. Values SHALL be stored in minutes and MAY include seconds as a fraction.
- **Percent.** Values SHALL be entered and shown with `%`. 40 SHALL mean 40%.

**Input and display:**
- Input SHALL accept the owner's decimal separator (`81.6` or `81,6`).
- Display SHALL follow the owner's language and region.
- A currency symbol unit (£, $, €, ¥ and the like) SHALL show before the number (£3,170.50). Any other unit SHALL show after it (81.6 kg).
- Changing a measure's format or places SHALL change only how its readings are shown, never their stored values.

**Automatic measures:** their format SHALL follow their source. Counts are numbers with 0 places, `share7` is a percent and `minutes7` is a duration.

**Habit numbers:** they SHALL show in the habit's own unit.

#### Scenario: Fractional kg
- **WHEN** Body weight has 1 decimal place and the owner records 81.65
- **THEN** 81.65 is stored, and the page shows 81.7 kg

#### Scenario: Hours and minutes
- **WHEN** Sleep is a duration measure and the owner records "7h 20m"
- **THEN** 440 minutes is stored, and the page shows 7h 20m

#### Scenario: Currency
- **WHEN** Savings has unit £, 2 decimal places, and holds 3170.5
- **THEN** it shows £3,170.50

#### Scenario: Unreadable input
- **WHEN** the owner types "seven" as a reading
- **THEN** the form refuses it, naming the value, and nothing is recorded

### Requirement: Recording readings
A reading SHALL have a date, a value and an optional note.

**Read measures:**
- A reading SHALL set the value.
- Several readings on one day SHALL all be kept, and the latest SHALL be the day's value.

**Counted measures:**
- A reading SHALL either add an amount or set the value.
- An amount SHALL NOT be zero, and MAY be negative, as a withdrawal is.

**Every reading:**
- A reading SHALL be correctable and deletable from the measure's history, with Undo.
- A reading SHALL NOT be dated in the future.

**Automatic measures:** their readings SHALL NOT be recorded by hand, but MAY be deleted.

#### Scenario: Correcting a reading
- **WHEN** the owner changes Thursday's Body weight reading from 81.9 to 81.6
- **THEN** the value and the chart read 81.6 for Thursday, and Undo puts 81.9 back

#### Scenario: A future date
- **WHEN** the owner records a reading dated tomorrow
- **THEN** the form refuses it, naming the date

### Requirement: Automatic measures
An automatic measure SHALL record one reading each day at the owner's day start, in the owner's time zone. The server records it, so the reading SHALL NOT depend on any device being open.

**Sources.** Each automatic measure SHALL count one of:
- Open tasks in the Inbox.
- Overdue tasks in a scope.
- Open tasks in a scope.
- Tasks completed in the last 7 days in a scope.
- The share of tasks completed in the last 7 days that are in a scope, as a percentage.
- Minutes tracked in the last 7 days on tasks in a scope.
- Days since an activity or habit was last logged, optionally counting only logs whose note contains a word.

**Scopes.** A scope SHALL be everything, a project, a label or a saved view. A view SHALL be read through its filter as the filter stands that day.

**History.**
- Readings SHALL start on the day the measure is made. No earlier day SHALL be filled in.
- A day missed because the server was down SHALL be recorded when it next runs, for the days it missed in the last 7 days, each counted as it stands then.

**What counts:** only tasks the owner can see SHALL be counted.

#### Scenario: Overdue in a label
- **WHEN** "Overdue #admin" is an automatic measure and four #admin tasks are overdue at the owner's day start
- **THEN** today's reading is 4

#### Scenario: Share in a saved view
- **WHEN** "P1 share" uses the saved view "P1", and of the 20 tasks completed in the last 7 days 8 are in that view
- **THEN** today's reading is 40%

#### Scenario: Days since a person
- **WHEN** "Days since Tom" counts days since Called a friend was last logged with a note containing "Tom", and that was 34 days ago
- **THEN** today's reading is 34

#### Scenario: No back-fill
- **WHEN** the owner makes "Inbox" today
- **THEN** its history starts today, with one reading

### Requirement: Habit numbers
Every habit SHALL offer numbers that can be read like a measure wherever one is picked:
- its streak
- its strength
- its kept rate over 1, 4 or 12 weeks
- its amount over 1, 4 or 12 weeks, for a habit with an amount
- its value, for a measured habit

**How they behave:**
- They SHALL be computed from the habit's records and SHALL NOT be stored.
- They SHALL have history from the habit's first day.
- They SHALL always equal what the habit's own page shows.
- They SHALL be listed under the habit ("Gym › strength") and SHALL NOT appear in the Measures tab until a goal uses one.

**Offline:** they work offline and converge as the habit's records do.

#### Scenario: Strength as a goal's number
- **WHEN** a goal "Gym strength 80" reads Gym › strength, and Gym's page shows strength 72
- **THEN** the goal reads 72 against a target of 80

#### Scenario: Full history
- **WHEN** a goal is made today on Call mum › streak, and Call mum has been kept for a year
- **THEN** the goal's chart shows the streak over the whole year

### Requirement: Measures tab and a measure's page
The Goals space SHALL have a Measures tab listing each measure with:
- its value and unit
- its change over the period chosen on the tab (1, 4 or 12 weeks), with the period remembered on the device
- a sparkline

A measure's page SHALL show its value, its chart and its history, a way to record a reading or add an amount (unless it is automatic) and its settings. Help on the tab or a page SHALL open the Measures guide. An empty Measures tab SHALL show one line and a link to the guide.

#### Scenario: Change over four weeks
- **WHEN** Body weight read 84.0 four weeks ago and reads 81.9 now, and lower is better
- **THEN** the tab shows −2.1 kg over 4 weeks as an improvement

#### Scenario: Help from the tab
- **WHEN** the owner opens help on the Measures tab
- **THEN** the Measures guide opens

### Requirement: Measures for the assistant, REST and the CLI
The MCP tools, `/api/v1/measures` and `ot` SHALL let a caller:
- list measures with their kind, unit, direction, value and change over 7 days
- read one measure with its readings between two dates
- record a reading or add an amount, by id or by name matched loosely, with an optional date (default today in the given time zone) and note
- create a measure

**Answers:**
- Recording SHALL answer with the measure's new value.
- A name matching more than one measure SHALL be refused with 400 `invalid_input`, listing the matches.
- An unknown name or id SHALL be refused with 404.
- Recording on an automatic measure SHALL be refused with 400 `invalid_input` naming `measure`.
- A future date SHALL be refused with 400 `invalid_input` naming `date`.

**Habit numbers:** they SHALL be readable through the same list, marked as habit numbers.

**Authentication:** the routes SHALL require a session or token like every `/api/v1` route, and answer 401 without one. On the public demo, writes SHALL count against its write budget, as other data writes do.

**Writes:** an assistant's writes SHALL be ops labelled as the assistant's, and undoable.

`ot measures` SHALL list measures, and `ot measure <name> <value>` SHALL record a reading (with `--add` for a counted measure's amount).

#### Scenario: Record by name
- **WHEN** an assistant records "squat" with value 92.5 and Squat 1RM is the only match
- **THEN** a reading of 92.5 kg is recorded today and the answer gives the new value

#### Scenario: Ambiguous name
- **WHEN** a caller records "s" and both Savings and Squat 1RM are measures
- **THEN** the call is refused with 400 `invalid_input` listing both, and nothing is recorded

#### Scenario: Without authentication
- **WHEN** `POST /api/v1/measures/{id}/readings` is called with no session or token
- **THEN** it answers 401 and nothing is recorded

#### Scenario: Recording an automatic measure
- **WHEN** a caller records a value on "Inbox", an automatic measure
- **THEN** it answers 400 `invalid_input` naming `measure`

#### Scenario: The CLI adds to a counted measure
- **WHEN** the owner runs `ot measure savings 50 --add`
- **THEN** £50 is added to Savings today and the new value is printed

### Requirement: Activity amounts on counted measures
A counted measure SHALL include the amounts its activities' effects add: on each day, each activity's total for the day × the effect's amount, added to the measure's value.

- These amounts SHALL appear in the measure's chart and change, and in its history as one line per activity and day ("Takeaway ×2 · +£28"). That line SHALL NOT be edited on the measure's page; changing the activity's total for the day changes it.
- A set value on a day SHALL include that day's activity amounts: amounts on later days add to it.
- Only counted measures SHALL be effect targets. A read or automatic measure SHALL NOT be offered.
- The assistant, REST and `ot` SHALL report the same value as the app.

**Offline and sync.** The amounts SHALL be worked out from the activity's logs and effects on each device, so they follow both as they sync, and are never stored as readings.

#### Scenario: Savings from deposits
- **WHEN** Savings is set to £3,000 on 1 December, and the activity Saved (£, effect +1 per £ on Savings) is logged with £50 on 3 December and £120 on 5 December
- **THEN** Savings is £3,170

#### Scenario: A set value that already includes the day
- **WHEN** the owner logs Saved £50 on 3 December, then sets Savings to £3,050 on 3 December
- **THEN** Savings is £3,050, not £3,100

#### Scenario: The same value everywhere
- **WHEN** the app shows Takeaway spend at £56 for the month
- **THEN** `get_measure` and `ot measures` show £56

### Requirement: Days since counts activity logs
An automatic "days since" measure on an activity SHALL count the days since the last day with a total above zero.

#### Scenario: Days since a takeaway
- **WHEN** Takeaway was last logged 6 days ago
- **THEN** "Days since Takeaway" reads 6

### Requirement: Organising measures
The owner SHALL be able to add or remove multiple labels when creating or editing a measure, choosing from the same suggestions as Activities or creating a label. Changes SHALL work offline and converge as one label list per measure, independent of other fields.

Measures SHALL offer no grouping (default) or grouping by label. Label groups SHALL list each measure once per live label in alphabetical sections, omitting empty sections. Measures without a live label SHALL appear under “No label” last among measures. “From habits” SHALL stay separate. The owner SHALL be able to choose the existing order (default), A–Z or Z–A within the list or label. These choices SHALL persist on this device independently of Activities, an earlier choice of grouping by category kept as grouping by label, and work offline. Groups SHALL reflect label changes after sync.

#### Scenario: Two categories, one measure
- **WHEN** Distance has Fitness and Outdoors and the owner groups by label
- **THEN** either row opens the same Distance history and grouping does not change any value

#### Scenario: Label deleted elsewhere
- **WHEN** a measure's only label is deleted on another device and the change syncs
- **THEN** the grouped list shows the measure once under “No label” and restoring the label returns it to its group

### Requirement: Measures follow label merges
A label merge SHALL replace the source label with the destination once on each non-deleted measure carrying the source, preserving other labels. The merge SHALL work offline in the same undoable batch as the task changes and source deletion. Undo SHALL restore the original assignments. Devices SHALL converge through the usual sync of each measure's label list.

#### Scenario: Merge and undo offline
- **WHEN** a person merges “Fitness” into “Sport” offline with a task labelled “Fitness” and measures labelled “Fitness, Health” and “Sport, Fitness”
- **THEN** the task carries “Sport” and the measures carry “Sport, Health” and “Sport” respectively
- **AND** one Undo restores “Fitness” and all three original label lists

### Requirement: Measures sections
The owner SHALL be able to sort measures into named sections of their own on the Measures tab, separate from labels. A section SHALL belong to one tab (activities or measures) and SHALL have a name and a place in order. On the Measures tab:
- "Add section" SHALL make a section.
- Group by section SHALL list each section under its header, in order, then the measures in none. It SHALL be the default grouping once a section exists.
- A section's header menu SHALL rename it, move it up or down, or delete it.
- Deleting a section SHALL move its measures to none and offer undo.

A measure's form SHALL offer its section. The assistant's `list_measures` SHALL give each measure's `section_id`. A section SHALL sync as an op like any other entity.

#### Scenario: Grouped by section
- **WHEN** the owner adds the section Morning and puts two measures in it
- **THEN** the Measures tab, grouped by section, lists Morning with those two, then the rest

#### Scenario: Deleting a section
- **WHEN** the owner deletes Morning from its header menu
- **THEN** its measures move to none, and undo brings the section and their place in it back
