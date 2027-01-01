# stats Specification

## Purpose
Personal scores for areas of life. Effort stats follow actions, measured stats read a measure or habit number, and composite stats combine weighted members. The app, assistant, REST API and command line report the same levels and period changes.

## Requirements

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

### Requirement: Effort level
An effort stat's level SHALL be worked out day by day, from the day the stat was made up to today:
- It SHALL start at the baseline. Actions before that day SHALL NOT count.
- The level SHALL be the baseline plus two parts, a fast part and a slow part.
- At the start of each day, each part SHALL decay:
  - the fast part SHALL halve every 5 days;
  - the slow part SHALL halve every 14 days (Days), 42 days (Weeks) or 120 days (Months).
- Then each day's points (see Effects on a stat) SHALL be added, half to each part.
- The level SHALL be kept within 0 to 100. When points would take it past either end, both parts SHALL shrink in proportion so the level sits at that end.
- Today's level SHALL include today's actions so far.

The level SHALL depend only on the stat, its effects, and the logs, records, tasks and readings they read. Every device, the server, the assistant, REST and `ot` SHALL show the same level from the same data.

**Offline and sync.** A device SHALL compute the level from its local data, offline. After devices sync, they SHALL show the same level.

#### Scenario: One pizza, then nothing
- **WHEN** Nutrition (baseline 50, lasts Weeks) has "Pizza −3", and the owner logs one pizza on the day it was made
- **THEN** the level is 47.0 that day, and 47.9 five days later with nothing else logged

#### Scenario: How long it lasts
- **WHEN** three stats with baseline 50 each take −10 on their first day and nothing after
- **THEN** 30 days later, the one that lasts Days reads 48.8, Weeks 46.9 and Months 45.7

#### Scenario: Two pizzas a week
- **WHEN** Nutrition (baseline 50, lasts Weeks) has "Pizza −3", and the owner logs two pizzas a week for four weeks
- **THEN** the level after four weeks is 38.0, in the band Bad

#### Scenario: Never past 100
- **WHEN** a stat at 98 takes +10 in a day
- **THEN** its level is 100, and with nothing after it fades from 100

### Requirement: Find a stat rule's source by name

The stat rule editor SHALL let the owner search eligible sources by name offline, distinguish their kinds, and select a match with the keyboard or pointer. Searching or selecting SHALL NOT add a rule. “Add” SHALL save the chosen kind and ID through the existing effect or hold operation, with unchanged validation and sync behavior.

#### Scenario: Find a task in a long list
- **WHEN** the owner types “renewal” among hundreds of tasks, moves to “Review insurance renewal” with an arrow key, and presses Enter
- **THEN** the editor shows that task as the choice without submitting the form
- **AND** adding the rule with valid points uses that task's ID

#### Scenario: Dismiss without replacing the choice
- **WHEN** the owner reopens the picker, types a query with no matches and presses Escape
- **THEN** the previous choice remains and the editor adds no rule

#### Scenario: Search for a hold
- **WHEN** the owner searches while adding a hold
- **THEN** measures are not offered and adding an eligible source requires no points

### Requirement: Effects on a stat
An effect SHALL be able to target a stat. Its amount SHALL be the points it adds, or takes when negative. Its source SHALL be one of:

| Source | Trigger | Points on a day |
|---|---|---|
| An activity | none | amount logged that day ÷ usual serving × points |
| A habit | done | points for a done day. For an amount habit: × that day's amount ÷ its daily target, so half the target gives half the points |
| A habit | tiny | points for a tiny day. With no tiny effect, a tiny day SHALL get half of done's points |
| A habit | failed | points on the date explicitly marked failed, or on an unattended due day itself once that day is over. A skip is excused. |
| A task | none | points on the day it is completed |
| A label or a project | done | points for each of its tasks completed that day |
| A label or a project | overdue | points for each of its open tasks that is overdue that day |
| A measure | over or under, with a threshold | points on each day its value is over (or under) the threshold |

Rules:
- A skipped habit day SHALL never move a stat.
- A project's tasks SHALL include those of its sub-projects.
- A task's overdue days SHALL be read from its current due date: moving a late task's date changes which past days it was overdue on.
- A measure's value on a day SHALL be its value at the end of that day, as the measure's page shows it.
- **Daily cap:** an effect MAY have a cap. Its points on a day SHALL then stop at the cap, in either direction.
- Points SHALL count on the owner's logical day (their day start), as habits and activities do.
- An effect whose source is deleted or in the Trash SHALL do nothing. Restoring the source SHALL bring its points back, including past days.
- Adding or removing an effect SHALL change the level as if it had always been there (or never had), from the day the stat was made.

**Offline and sync.** Adding, editing and removing an effect SHALL be ops. Two devices adding effects to one stat offline SHALL keep both.

#### Scenario: Chocolate by the gram
- **WHEN** Nutrition (baseline 50) has "Chocolate −1" and Chocolate's usual serving is 20 g, and the owner logs 45 g
- **THEN** Nutrition takes −2.25 and reads 47.75

#### Scenario: A missed call
- **WHEN** Family has "Call mum, failed −2" and Call mum is due on Sunday, and Sunday ends with no call
- **THEN** once Sunday is over, Family takes −2 on Sunday

#### Scenario: A skipped day
- **WHEN** the owner skips Sunday's Call mum
- **THEN** Family does not move

#### Scenario: A daily cap
- **WHEN** Organisation has "#admin done +2, cap +8", and the owner completes 20 #admin tasks in one afternoon
- **THEN** Organisation takes +8 that day

#### Scenario: Overdue tasks
- **WHEN** Organisation has "#admin overdue −1, cap −5", and three #admin tasks are overdue all of Tuesday
- **THEN** Organisation takes −3 on Tuesday

#### Scenario: A measure threshold
- **WHEN** Organisation has "Inbox over 20: −3", and the Inbox measure reads 23 on Wednesday
- **THEN** Organisation takes −3 on Wednesday

#### Scenario: An amount habit
- **WHEN** Hydration has "Water, done +4" and Water's daily target is 8 glasses, and the owner drinks 4 glasses
- **THEN** Hydration takes +2 that day

#### Scenario: A trashed task
- **WHEN** Focus has "Write the report +5", the task was completed on Monday, and the owner then moves it to the Trash
- **THEN** Focus no longer has Monday's +5

### Requirement: Bands
A stat's level SHALL be named by one of five bands: Very bad, Bad, OK, Good or Excellent. By default:
- below 20 is Very bad;
- 20 to below 40 is Bad;
- 40 to below 60 is OK;
- 60 to below 80 is Good;
- 80 and above is Excellent.

The owner SHALL be able to move the four boundaries of a stat, each between 0 and 100 and each above the one before. The form SHALL refuse boundaries out of order.

#### Scenario: Default bands
- **WHEN** a stat reads 61
- **THEN** its band is Good

#### Scenario: Moved boundaries
- **WHEN** the owner sets Focus's boundaries to 30, 50, 70 and 90, and Focus reads 61
- **THEN** its band is OK

### Requirement: Stats tab and a stat's page
The Goals space SHALL have a Stats tab next to Goals and Measures, on every screen width and on the phone.

**The tab:**
- one row per stat, in the owner's order, with its icon, title, level, band, change over the period and a sparkline;
- the period SHALL be the Goals space's period switch (1, 4 or 12 weeks), shared with Measures;
- New stat;
- with no stats: one line and a link to the Stats guide.

**A stat's page:**
- its level, band and change over the period;
- a chart of its level over the period, with the bands as stripes behind;
- its effects, each with its source, trigger and points, added, edited and removed in place;
- "What moved it": for each day of the period with points, each action and its points, newest day first, and the drift over the period in one line;
- Edit (title, icon, colour, baseline, how long it lasts, bands) and Delete, with Undo.

The tab and the page SHALL work offline and SHALL stay within the interface budget: one scroller, no more than two rows of chrome above the first row.

#### Scenario: The Stats tab
- **WHEN** the owner has Nutrition at 62 (+4 over 4 weeks) and Focus at 38
- **THEN** the Stats tab shows Nutrition, Good, +4, and Focus, Bad

#### Scenario: What moved it
- **WHEN** the owner logged two pizzas on Friday and went to the gym on Saturday, and Nutrition has "Pizza −3"
- **THEN** Nutrition's page lists Friday: Pizza ×2 −6, and the drift over the period

#### Scenario: On a phone
- **WHEN** the owner opens the Goals space on a phone
- **THEN** it has the Stats tab, and a stat opens as its page

#### Scenario: Empty
- **WHEN** the owner opens the Stats tab with no stats
- **THEN** it shows one line and a link to the Stats guide

### Requirement: Stats for the assistant, REST and ot
The assistant (MCP), REST and `ot` SHALL read stats: each stat's level, band and change over a period, and one stat's summary with its effects and what moved it. They SHALL NOT create or edit stats or effects.

**MCP:** `list_stats` and `stat_summary` (reads). User-written titles SHALL be returned as untrusted text. The in-app assistant SHALL NOT offer them until its disclosure names stats.

**REST:**

| Route | Purpose |
|---|---|
| `GET /api/v1/stats` | List stats, with `weeks` (1, 4 or 12; default 4) for the change |
| `GET /api/v1/stats/{id}` | One stat: level, band, change, effects and what moved it |

**Rules:**
- Every route SHALL require a signed-in user or a token. A token SHALL see only its owner's stats.
- An unknown or deleted id SHALL answer 404. A `weeks` other than 1, 4 or 12 SHALL answer 400 with a message.
- On an account with encrypted content, titles SHALL stay encrypted, and `ot stats <name>` SHALL be refused saying to use the id.

**`ot`:** `ot stats` lists stats; `ot stats <name or id>` shows one stat's summary.

#### Scenario: List over REST
- **WHEN** a signed-in client calls `GET /api/v1/stats?weeks=1`
- **THEN** the answer lists each stat with its level, band and change over 1 week

#### Scenario: Not signed in
- **WHEN** a request without a session or token calls `GET /api/v1/stats`
- **THEN** it is refused with 401

#### Scenario: Unknown stat
- **WHEN** a signed-in client calls `GET /api/v1/stats/nope`
- **THEN** it is answered with 404

#### Scenario: A bad period
- **WHEN** a signed-in client calls `GET /api/v1/stats?weeks=3`
- **THEN** it is answered with 400, saying weeks is 1, 4 or 12

#### Scenario: From the assistant
- **WHEN** the assistant calls `stat_summary` for Nutrition
- **THEN** it gets the level, band, change and the actions that moved it, the same as Nutrition's page shows

### Requirement: Stats guides
The app SHALL have two guides:
- **"Stats":** effort stats, effects and caps, drift and "how long it lasts" in plain words, bands, and "What moved it", with Nutrition and Organisation worked end to end. It SHALL open with `?` from the Stats tab and from a stat's page.
- **"Goals, stats and measures":** the model on one page, achieve (goals), maintain (stats) and record (measures), with a "you want → use" table and one example of each.

Each guide SHALL stay under 600 words. The Goals, Habits, Activities, MCP and CLI guides SHALL each link to the Stats guide in one line.

#### Scenario: Help from the Stats tab
- **WHEN** the owner presses `?` on the Stats tab
- **THEN** the Stats guide opens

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

### Requirement: Composite stats
A stat MAY be of the kind `composite`: other stats combined with weights. The members SHALL be links from a member stat to the composite, each with a weight above 0.
- A member SHALL be any live stat of the owner: effort, measured or composite.
- A stat SHALL never contain itself, directly or through other composites. Adding a member that would do so SHALL be refused.
- A deleted member SHALL do nothing until it is restored.

**The level:**
- It SHALL be the weighted mean of the members' levels, each counted as at most 100.
- A member with no level SHALL be left out, and the others' weights scaled up to fill its share.
- With no member that has a level, the composite SHALL have no level.
- It SHALL be worked out for each day from the members' levels on that day.
- It SHALL be the same in the app and on the server.

A composite's bands SHALL default to 20, 40, 60 and 80, and the owner SHALL be able to move them.

**Offline and sync.**
- Adding a member, removing one and changing a weight SHALL each be one op, and work offline.
- Two devices adding members offline SHALL keep both.
- Two devices changing the same weight SHALL end with the later one.

#### Scenario: Health
- **WHEN** Health is Nutrition 35%, Fitness 25%, Strength 20% and Sleep 20%, and their levels are 60, 70, 117 and 50
- **THEN** Health's level is 68.5, with Strength counted as 100

#### Scenario: A member with no reading
- **WHEN** Strength has no reading yet
- **THEN** Health is the weighted mean of Nutrition, Fitness and Sleep, their weights scaled to 100%

#### Scenario: No loops
- **WHEN** the owner tries to add Health as a member of Wellbeing, while Wellbeing is a member of Health
- **THEN** it is refused, and nothing is written

### Requirement: Period breakdown
For a period of 1, 4 or 12 weeks, every stat SHALL give one breakdown of its change over the period into named parts, ending with the drift.

**Effort stat:**
- Each action's points over the period SHALL be summed by its source.
- The drift SHALL be the change minus those points.

**Measured stat:**
- The whole change SHALL be one part named after its measure.

**Composite stat:**
- Each member's breakdown SHALL be scaled by the member's share of the weights, then merged by action.
- In the assistant's summary and `ot stats`, rounding leftovers SHALL form a part named "other", and the parts and the drift SHALL add up to the change, rounded to whole points.

In the app, every part SHALL show its own points to tenths, however small, and no part named Other SHALL show: the shown parts and Fading SHALL add up exactly to the change to tenths, each shown value within a tenth of its own, the rounding left over going to the rows it moves least. A part SHALL keep its row even when its share rounds to nothing. A composite's change that its members' parts and drift do not explain (a member starting or ending its readings in the period) SHALL show as New members, not as drift. The change on a stat's row of the Stats tab SHALL show to tenths too.

Each part SHALL name its action, how many times it happened (when more than once) and the stat it moved. The breakdown SHALL show:
- in an opened row of the Stats tab;
- in the assistant's summary;
- in `ot stats <name>`.

On a stat's page, Day, Week or Month and the arrows SHALL sit above the chart and choose one calendar period for the page (a week by default), with weeks starting on the preferred first day of the week. The chart SHALL span that period up to today at most: the week, the month, or for a day the seven days up to it. An effort or measured stat's breakdown SHALL cover that period; a composite's page SHALL show no breakdown. The change SHALL run from the end of the day before the period to the end of its last day, or today when the period holds today. For a day the page SHALL list one row per part with its points, largest first, then the drift as Fading and the change. For a week it SHALL list the days, newest first, each with its parts, leaving out a day where nothing was done; for a month, the weeks, newest first, each folded to its name and the sum of the rows it opens to (its days' parts; the week's drift is not in it) except the latest, opening to its days; then the period's Fading and change, so the weeks and Fading add up to the change. A part from a habit, label or project SHALL say what earned it (done, tiny, failed, late). On a wide screen the breakdown SHALL be no wider than a reading column. Arrows SHALL step to the previous and next period, never past the current one or before the stat's first day.

#### Scenario: Small actions keep their rows
- **WHEN** Stretch, Walk and Stairs each gave Fitness 0.3 points today and the owner chooses Day
- **THEN** the breakdown lists Stretch +0.3, Walk +0.3 and Stairs +0.3, no Other row, and with Fading they add up to the Change shown

#### Scenario: Health this week
- **WHEN** Health's members moved over the Stats tab's period by Pizza ×2 −6 Nutrition, Gym ×3 +9 Fitness and Sleep −4, and the owner opens Health's row on the Stats tab
- **THEN** the row lists each part scaled by its member's weight, then the drift, and the parts and drift add up to Health's change

#### Scenario: The chart follows the period
- **WHEN** the owner opens Nutrition, chooses Month and steps back to November
- **THEN** the chart spans 1 to 30 November and the breakdown reads November

#### Scenario: An effort stat
- **WHEN** Nutrition changed by −5 over 4 weeks with Pizza −9, Salad +6 and a drift of −2
- **THEN** its rolling breakdown is "Pizza ×3 −9 · Salad ×3 +6 · drift −2"

#### Scenario: Last month
- **WHEN** it is 1 February, Pizza ×2 −6 was logged on 30 January, and the owner chooses Month and steps back once
- **THEN** the page reads January with the row Pizza ×2 −6, and the previous arrow is disabled when the stat was made in January

#### Scenario: A week by day
- **WHEN** Walk was failed on Tuesday and Pizza logged twice on Thursday this week, and the owner opens the stat
- **THEN** the week lists Thursday with Pizza ×2, then Tuesday with "Walk failed", then Fading and the change, and no other day

#### Scenario: A month by week
- **WHEN** the owner chooses Month
- **THEN** the latest week with points is open with its days and each earlier week shows only its name and the sum of the rows it lists until opened

#### Scenario: A week's figure is what it lists
- **WHEN** a stat's month shows this week with two actions of +1 yesterday while the stat faded by 3 that week, and the week before with +22 of actions
- **THEN** this week reads +2, the week before +22, Fading −3 and the change +21

### Requirement: Over time on the Stats tab
The Stats tab SHALL show one chart of the levels of the stats the owner ticks, over the chosen period, above the rows and in the same scroller.
- Each stat SHALL have its own line in its colour.
- The default band stripes SHALL be behind the lines.
- With none ticked, the chart SHALL be hidden.
- The ticks SHALL be remembered on the device.

Composites SHALL be listed first.

#### Scenario: Ticking two stats
- **WHEN** the owner ticks Health and Nutrition on the Stats tab
- **THEN** one chart above the rows shows both, and it is still there after a reload

### Requirement: Composite stat screens
The stat form SHALL offer Composite as a kind when creating. A composite's page SHALL show:
- the level, band and change;
- the period and the chart, as any stat's page;
- **Made of** in place of Effects and the breakdown: each member with its level, its change over the chosen period, its weight and share, the weight edited in place, and members added and removed in place.

#### Scenario: Making Health
- **WHEN** the owner creates the composite Health and adds Nutrition 35, Fitness 25, Strength 20 and Sleep 20
- **THEN** Made of lists the four with 35%, 25%, 20% and 20%, and the level is their weighted mean

#### Scenario: Health's members this week
- **WHEN** Nutrition lost 2 this week after two Eat chocolate logs and Fitness gained 3, and the owner opens Health on Week
- **THEN** Made of shows Nutrition −2 and Fitness +3 beside their levels, and the page has no breakdown

### Requirement: Composites and breakdowns for the assistant, REST and ot
`list_stats`, `stat_summary`, `GET /api/v1/stats`, `GET /api/v1/stats/{id}` and `ot stats` SHALL include composites.
- A composite SHALL list its `members`, each with its id, title, weight and share.
- Every stat summary SHALL include its `breakdown` for the period: the parts, each with its action, count, stat and points, and the drift.
- The routes SHALL keep their authentication and errors.

#### Scenario: Health from the assistant
- **WHEN** the assistant asks `stat_summary` for Health at 1 week
- **THEN** the answer has its members with weights and shares, and a breakdown whose parts and drift add up to the change

#### Scenario: Not signed in
- **WHEN** a request to `GET /api/v1/stats/{id}` carries no session or token
- **THEN** it is refused with 401

#### Scenario: Unknown stat
- **WHEN** a client asks `GET /api/v1/stats/{id}` for an id that is not one of its stats
- **THEN** it gets 404

### Requirement: Immediate failed habit effects
A habit effect labelled failed SHALL apply once on the date explicitly marked failed. An unmarked missed day SHALL apply on that day, once it is over; today SHALL not be charged before it ends. Skips SHALL have no effect.

#### Scenario: Immediate failed habit effects
- **WHEN** a habit with a −2 failure effect is marked failed today
- **THEN** the stat loses two points today and undoing the mark removes that penalty.

#### Scenario: A missed day is charged on that day
- **WHEN** a daily habit with a −2 failure effect is left unticked on Saturday and ticked on Sunday
- **THEN** the stat's breakdown shows the failure under Saturday and only the done points under Sunday.

### Requirement: Foldable core stats
The Stats tab SHALL label top-level stats Core stats and nest members under every composite they belong to. Each composite with members SHALL fold independently without changing chart selection.

#### Scenario: Foldable core stats
- **WHEN** Nutrition contributes to Health and the owner folds Health
- **THEN** Nutrition disappears under Health and its selected chart line remains visible.

### Requirement: Setting an effort stat by hand
An effort stat's menu SHALL offer Set level, which takes a level from 0 to 100 and a day no later than today. From that day, after the day's own points, the stat's level SHALL be that value, and it SHALL then fade towards its baseline as a fresh change of that size would. It SHALL be stored as an entry with the stat's id and mode "set"; of two on one day the later SHALL count. The set SHALL be one undoable action, work offline, and give the same level on the stat's page, in the assistant's summary and in `ot stats`. The breakdown SHALL show it as its own part, "Set by hand", not as fading. Measured and composite stats SHALL NOT offer it.

#### Scenario: Set to 80
- **WHEN** Mood reads 50 and the owner sets it to 80 today
- **THEN** Mood reads 80, the breakdown shows "Set by hand +30", and Undo puts it back to 50

#### Scenario: Out of range
- **WHEN** the owner types 120
- **THEN** nothing is saved and the dialog asks for a level from 0 to 100

### Requirement: Stats radar
With three or more core stats, the Stats tab SHALL show a radar above the list: one spoke per core stat in the list's order, clockwise from the top, its current score drawn out along the spoke from 0 at the centre to 100 at the edge (scores above 100 at the edge, no reading at the centre), with rings at 33, 66 and 100. It SHALL draw at most 12 spokes and say how many more stats are in the list. A composite stat's page SHALL show the same radar of its parts, in the order of its Made of list, when it has three or more. Each spoke and its point SHALL be coloured by that stat's score: green at 100 and over, amber at 66, red at 33 and below, mixed between. Each spoke's tip SHALL name its stat and show its score, outside the plot, the label growing away from it (to the side for a spoke on either side, centred at the top and bottom), each label opening that stat; a long name SHALL wrap to two lines within the room to the card's edge, then be cut; a stat with no reading SHALL show a dash, read as "No reading"; there SHALL be no legend. No two labels' tap areas, nor their text, SHALL overlap: the radar SHALL draw as many spokes, up to 12, as fit its width at the person's text size, and count the rest as in the list. With more than 8 spokes the plot SHALL draw smaller, so the labels keep their room, and the labels SHALL be one line of text rather than buttons, since neighbouring tips sit closer than a tap target, or two lines, is tall: the list under the radar opens each stat. Each way in SHALL be named for assistive technology with both name and score. On the Stats tab, a mouse over the radar SHALL pick the spoke nearest its direction from the centre, none close to the centre: that spoke and its point SHALL draw thicker, and a card over the point, inside the radar's box, SHALL give the stat's name (a long one wrapping), score, band and change over the tab's period, coloured as in the list. A touch SHALL not show the card. A composite's radar SHALL take the same parts as its Made of list, a part without a reading at the centre. Fewer than three stats SHALL draw no radar.

#### Scenario: Three core stats
- **WHEN** Sleep scores 90, Food 50 and Focus 20
- **THEN** the Stats tab shows a radar with three spokes, Focus's red and Sleep's mostly green, each named with its score at its tip, and choosing Food's label opens Food's page

#### Scenario: A composite's parts
- **WHEN** Health is made of Sleep, Food and Moves
- **THEN** Health's page shows a radar of those three, in the Made of order

#### Scenario: Too few
- **WHEN** there are two stats
- **THEN** no radar is shown

#### Scenario: Hover the radar
- **WHEN** the owner points a mouse between the centre and Energy's tip on the Stats tab
- **THEN** Energy's spoke draws thicker and a card over its point reads Energy 71, Good, +21 over 4 weeks

### Requirement: Members sit a level in on the Stats tab
On the Stats tab, an unfolded composite's members SHALL sit in from the list's start, by the same amount at each of the first three levels, under their composite; their band, change, score, chart and chevrons SHALL keep the same column at the end as every other row's.

Every row SHALL keep to one line at every width: the tick, icon, name and band on the left, the score, sparkline and breakdown chevron on the right, never wrapped under the name. On a phone the name MAY take two lines and the band and change MAY wrap under it, never into the score; the sparkline SHALL be narrower, and the arrow after the name and the breakdown's chevron SHALL be hidden, the whole name still opening the stat and the sparkline still opening the breakdown. On a 320 px phone a member three levels deep SHALL keep room for its name. A row SHALL start with its tick. A composite's fold SHALL stand where a stat's icon does, after the tick, so no row keeps an empty column and every name in a list starts in one place; on touch the fold SHALL keep a whole 44 px target.

#### Scenario: Unfolded composite
- **WHEN** the owner unfolds Health on the Stats tab
- **THEN** each member's name sits further in from the start than Health's, and its score and chart line up with Health's

#### Scenario: Three levels on a phone
- **WHEN** the owner opens the Stats tab on a 390 px phone with Health made of Body Fat and Strength, and Strength made of Squat, all unfolded
- **THEN** each row reads on one line with its score and sparkline at its end, and Squat's tick sits right of Strength's

#### Scenario: No empty column
- **WHEN** the list holds the composite Wellbeing and the stat Energy
- **THEN** Wellbeing's row reads its tick, its fold and its name, Energy's its tick, icon and name, and both names start in one place

### Requirement: Unfold a composite's parts on its page
On a composite stat's page, each member under "Made of" SHALL be opened by its name, and SHALL unfold with a chevron beside it, named "Parts of <name>", to show what moved it, top down:

- A composite member SHALL unfold to its own members, each with its score, its change over the page's period, its share, and its own chevron and name, recursively. A member already above it on that path (a synced loop) SHALL not unfold again.
- Any other member SHALL unfold to its breakdown over the page's period, as on its own page, without a second Breakdown heading.
- Folding a member SHALL hide everything under it. Unfolding SHALL last while the page is open.

#### Scenario: Top down
- **WHEN** Health is made of Fitness, a composite made of Running, and the owner unfolds Fitness, then Running
- **THEN** Running is listed under Fitness with its score, and Running's breakdown for the page's period shows under it

#### Scenario: Open a part
- **WHEN** the owner chooses Fitness's name under "Made of"
- **THEN** Fitness's page opens

### Requirement: Breakdown rows open their sources and logs
On a stat's page, a Breakdown row SHALL open its source: an activity or habit its page, a project or label its list, a task its panel, and a measure its page (a habit's number the habit, another stat that stat). What lives in another workspace SHALL open there. An activity's row on a day SHALL instead fold open to that day's logs of the activity, newest first, each with its time, amount and note; choosing a log SHALL open the log dialog to edit it, and a last line SHALL open the activity. A row whose source is gone SHALL show as before and open nothing.

#### Scenario: An activity's logs
- **WHEN** Pizza was logged at lunch and at dinner on Friday and the user opens Pizza's row under Friday
- **THEN** both logs show, dinner first, with their notes, and choosing lunch opens it to edit

#### Scenario: A habit's row
- **WHEN** the user chooses Walk's row in the Breakdown
- **THEN** Walk's habit page opens

### Requirement: The stat form explains its fields

Each field of the stat form SHALL have a **?** after its label whose text says what the field does, shown as a tooltip on hover or keyboard focus and under the label after a tap on a touch screen. The fields are Kind, Rests at, Effort lasts, Bands start at, Measure, Last days, Average per, Confirm days with, Read, From goal, Zero, Hundred, Floor and Fade, each where the form shows it. The form's footer SHALL offer **Help**, opening the Stats guide beside the form without closing it.

#### Scenario: A field's explanation

- **WHEN** the person hovers or focuses the **?** after **Rests at** on a new effort stat
- **THEN** a tooltip says the score with no effort is where it rests and that it fades back there

#### Scenario: On a phone

- **WHEN** the person taps the **?** after **Zero** on a measured stat
- **THEN** its explanation shows under the label

#### Scenario: The guide

- **WHEN** the person chooses **Help** in the form
- **THEN** the Stats guide opens beside the form, and what was typed stays
