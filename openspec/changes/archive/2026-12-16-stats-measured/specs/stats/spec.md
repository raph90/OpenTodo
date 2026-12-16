## MODIFIED Requirements

### Requirement: Stats
A stat SHALL track an area of life. Effort stats have a level from 0 to 100. Each stat SHALL have:
- a title, an icon and a colour;
- a kind, defaulting to `effort`;
- for effort, a baseline: the level it starts at, 50 by default;
- for effort, "How long it lasts": Days, Weeks (the default) or Months;
- band boundaries (see Bands).

Stats SHALL be personal, like goals and measures: never shared, and never shown to other members of a shared project.

Deleting a stat SHALL be undoable. A deleted stat's effects SHALL do nothing until it is restored.

**Offline and sync.** Creating, editing, reordering and deleting a stat SHALL be ops, and work offline. Two devices editing different fields of a stat offline SHALL keep both edits. When they edit the same field, the later edit SHALL win on every device.

#### Scenario: A new stat
- **WHEN** the owner creates the stat Nutrition with the defaults
- **THEN** its level is 50, its band is OK, and it lasts Weeks

#### Scenario: Created offline
- **WHEN** the owner creates a stat on a device with no connection
- **THEN** it shows at once on that device, and on the others after they sync

## ADDED Requirements

### Requirement: Measured stats
A measured stat SHALL read one measure, chosen from:
- a read, counted or automatic measure;
- a habit number (streak, strength, rate or amount).

A measured stat SHALL have:
- **zero** and **hundred:** the measure's values that are level 0 and level 100.
  - Picking a goal on the measure SHALL fill them from the goal's start and target.
  - Changing that goal later SHALL NOT change them.
  - For a measure where lower is better, zero SHALL be above hundred.
- **read:** `estimate` (the default) or `average`. A stat on an automatic measure or a habit number SHALL read the latest value, whatever this says.
- **floor:** the value an estimate fades towards. It SHALL default to zero.
- **How fast it fades:** Slow, Normal (the default) or Fast.

A measured stat's kind SHALL NOT change after it is created. A measured stat SHALL take no points: effects with points that target it SHALL do nothing.

**Offline and sync.** A measured stat's settings SHALL be fields of the stat, written as ops, so they work offline. Two devices editing different fields offline SHALL keep both edits. When they edit the same field, the later edit SHALL win.

#### Scenario: Strength on Squat 1RM
- **WHEN** the owner creates the measured stat Strength on the measure Squat 1RM and picks the goal "Squat 90 kg" (start 60 kg)
- **THEN** zero is 60 kg, hundred is 90 kg, the floor is 60 kg, it reads an estimate, and it fades at Normal speed

#### Scenario: The goal moves on
- **WHEN** the goal "Squat 90 kg" is raised to 100 kg
- **THEN** Strength's hundred stays 90 kg, and its level does not change

#### Scenario: Points on a measured stat
- **WHEN** an activity has an effect of −1 points on Strength
- **THEN** Strength's level does not change when the activity is logged

### Requirement: Measured level
A measured stat's level SHALL be worked out day by day from its measure's readings:
- **Before the first reading** the stat SHALL have no level.
- **Estimate:**
  - A day with a reading SHALL set the estimate E, and the tested value T, to that day's reading.
  - On a day with no reading:
    - If a holding action or a reading fell on that day or any of the 7 days before it, E SHALL stay as it is. So the first 7 days off are a grace period.
    - Otherwise E SHALL fade towards the floor F: `E = F + (E − F) × 0.5^(1/H)`. The half-life H SHALL be 63 days (Slow), 35 days (Normal) or 14 days (Fast).
  - On a day with a holding action and E below T, E SHALL then win back a fifth of the gap: `E = E + (T − E) × 0.2`. E SHALL NOT go above T without a new reading.
- **Average:**
  - E SHALL be the mean of the readings of the last 7 days, including today.
  - With no reading in those days, E SHALL stay at its last value.
- **Latest:** for an automatic measure or a habit number, E SHALL be the latest value on or before the day.
- **The level** SHALL be `100 × (E − zero) ÷ (hundred − zero)`.
  - It SHALL never be below 0.
  - It SHALL have no top.
  - When zero equals hundred, the level SHALL be 0.

Levels SHALL be computed, never stored. They SHALL be the same in the app and on the server, for the same readings, settings and holding actions.

#### Scenario: Three weeks off
- **WHEN** Strength (zero and floor 60 kg, hundred 90 kg, Normal) was tested at 90 kg, and nothing has held it for 21 days
- **THEN** its estimate is about 82.7 kg after the 7-day grace, and its level is about 76

#### Scenario: Held by Gym
- **WHEN** Gym, a holding habit, is done every few days after the 90 kg test
- **THEN** the estimate stays at 90 kg and the level at 100

#### Scenario: Regaining
- **WHEN** Strength has faded to 80 kg from a 90 kg test, and Gym is done
- **THEN** that day the estimate rises to 82 kg

#### Scenario: Past the target
- **WHEN** the owner records a 95 kg Squat 1RM
- **THEN** Strength's level is about 117

#### Scenario: Lower is better
- **WHEN** a stat on Overdue tasks (an automatic measure) has zero 15 and hundred 0, and today's reading is 3
- **THEN** its level is 80

#### Scenario: Sleep as an average
- **WHEN** Sleep reads the average of Sleep hours with zero 5 h and hundred 8 h, and the last 7 days' readings average 7.1 h
- **THEN** its level is 70

#### Scenario: No reading yet
- **WHEN** a measured stat's measure has no readings
- **THEN** the stat has no level, and its page says a reading starts it

### Requirement: Holding actions
A holding action SHALL be an effect on a measured stat with `holds` in place of points. Its source SHALL be one of:
- an activity: a day it is logged;
- a habit: a day it is done or tiny;
- a task: the day it is completed;
- a label or a project: a day one of its tasks is completed.

Holding actions SHALL be added and removed on the stat's page. Each SHALL be one op.

**Offline and sync.** Two devices adding holding actions to one stat offline SHALL keep both.

#### Scenario: Gym holds Strength
- **WHEN** the owner adds the habit Gym as a holding action of Strength
- **THEN** each day Gym is done stops Strength fading for 7 days

#### Scenario: A skipped day holds nothing
- **WHEN** the owner skips Gym
- **THEN** that day does not hold Strength

### Requirement: Measured stat bands
A measured stat's bands SHALL default to 25 (Bad), 50 (OK), 75 (Good) and 100 (Excellent), so Excellent means at or past the target. The owner SHALL be able to move them, as on an effort stat. A boundary SHALL be at most 100. A level above 100 SHALL be Excellent.

#### Scenario: At the target
- **WHEN** Strength's level is 100 with the default bands
- **THEN** its band is Excellent

### Requirement: Measured stat screens
The stat form SHALL ask for the kind first, including Effort and Measured. For a measured stat it SHALL ask for:
- the measure, from the measures and habit numbers;
- how to read it (Estimate or Average), but only for a read or counted measure;
- zero and hundred, with a goal on the measure offered to fill them;
- the floor, only for Estimate;
- how fast it fades, only for Estimate.

A measured stat's page SHALL show:
- the level, band and change, as on an effort stat;
- for an estimate, the estimate and the last test in one line: "Squat ≈ 83 kg (tested 90 kg, 3 weeks ago)";
- for an average or a latest value, the value it read;
- the chart of the level, with its band stripes and an axis that reaches past 100 when the level does;
- **Held by** in place of Effects (for an estimate only), with holding actions added and removed in place;
- **What moved it**, listing:
  - each day with a reading ("Tested 90 kg");
  - each day an estimate won some back ("Gym · regained 2 kg");
  - the fade over the period as its last line ("Fading towards 60 kg").

The Stats tab SHALL show a measured stat's row like an effort stat's row. A stat with no level SHALL show "No reading" in place of its level.

#### Scenario: Strength's page
- **WHEN** the owner opens Strength three weeks after a 90 kg test with no gym
- **THEN** the page reads "Squat ≈ 82.7 kg (tested 90 kg, 3 weeks ago)", Held by lists Gym, and What moved it ends with the fade

#### Scenario: Making Sleep
- **WHEN** the owner chooses Measured, picks Sleep hours and chooses Average
- **THEN** the form asks for zero and hundred and does not ask for a floor or a fade speed

### Requirement: Measured stats for the assistant, REST and ot
`list_stats`, `stat_summary`, `GET /api/v1/stats`, `GET /api/v1/stats/{id}` and `ot stats` SHALL include measured stats. Each SHALL have:
- its kind and how it reads;
- its estimate, tested value and test date (for an estimate) or the value it read;
- the measure's unit.

A stat with no reading SHALL have a null level and band. A summary SHALL list its holding actions in place of effects with points. The routes SHALL keep their authentication and errors.

#### Scenario: Strength over REST
- **WHEN** a client with a read token asks `GET /api/v1/stats/{id}` for Strength
- **THEN** the answer has kind `measured`, the level, the estimate in kg, the tested value and its date

#### Scenario: Not signed in
- **WHEN** a request to `GET /api/v1/stats` carries no session or token
- **THEN** it is refused with 401

#### Scenario: A stat with no reading
- **WHEN** the assistant lists stats and one measured stat has no reading
- **THEN** that stat's level and band are null, and the others are listed as usual
