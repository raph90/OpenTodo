# stats Specification

## Purpose
Scores from 0 to 100 for areas of a person's life (effort stats with a baseline, a two-speed fade and bands), the effects that move them from activities, habits, tasks, labels, projects and measures; their screens, and their assistant, REST and command-line surfaces.

## Requirements

### Requirement: Stats
A stat SHALL be something to maintain, with a level from 0 to 100. Each stat SHALL have:
- a title, an icon and a colour;
- a kind; this change adds `effort`;
- a baseline: the level it starts at, 50 by default;
- "How long it lasts": Days, Weeks (the default) or Months;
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

### Requirement: Effects on a stat
An effect SHALL be able to target a stat. Its amount SHALL be the points it adds, or takes when negative. Its source SHALL be one of:

| Source | Trigger | Points on a day |
|---|---|---|
| An activity | none | amount logged that day ÷ usual serving × points |
| A habit | done | points for a done day. For an amount habit: × that day's amount ÷ its daily target, so half the target gives half the points |
| A habit | tiny | points for a tiny day. With no tiny effect, a tiny day SHALL get half of done's points |
| A habit | missed | points on the day after a due day ended not done and not skipped, as the habit's own streak decides it |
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
- **WHEN** Family has "Call mum, missed −2" and Call mum is due on Sunday, and Sunday ends with no call
- **THEN** Family takes −2 on Monday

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
