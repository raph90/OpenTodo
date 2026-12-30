## MODIFIED Requirements

### Requirement: Measured stats
A measured stat SHALL read one source:
- a read, counted or automatic measure;
- a habit number (streak, strength, rate or amount);
- an activity, using the rolling rate rules instead of estimate or average settings.

A measured stat SHALL have:
- **zero** and **hundred:** the source values that are level 0 and level 100.
  - Picking a goal on the measure SHALL fill them from the goal's start and target.
  - Changing that goal later SHALL NOT change them.
  - For a measure where lower is better, zero SHALL be above hundred.
- For non-activity sources, **read:** `estimate` (the default) or `average`. A stat on an automatic measure or a habit number SHALL read the latest value, whatever this says.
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

### Requirement: Stats for the assistant, REST and ot
The assistant (MCP), REST and `ot` SHALL read stats: each stat's level, band and change over a period, and one stat's summary with its effects and what moved it. Only MCP with write permission SHALL also allow configuring activity measurements and composite membership as specified in `mcp-server`. No interface listed here SHALL write point effects. MCP uses synced data only, fails offline and writes through ops that converge with offline edits.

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

## ADDED Requirements

### Requirement: Rolling activity rates
The measured stat editor SHALL offer one activity, a positive whole number of days, a daily or weekly rate, distinct finite endpoints and an optional daily confirmation habit. The score on each local date SHALL use exactly that many calendar dates ending on that date, independent of chart period. With a habit only full completions count, including zero consumption. Otherwise count finished days and today once logged. Never fill gaps from older dates.

Divide summed amounts by included days and multiply by seven for a weekly rate. Use the measured scale in either direction, capping each contribution to a composite at 100. Show rate, unit and days included out of window length on the stat page and in summaries. With no included days or an unavailable linked source, return no reading, never a stale score. Offline edits, corrections and undone confirmations SHALL recalculate locally and converge after sync.

#### Scenario: Mixed coverage
- **WHEN** ten of fourteen days are confirmed, with four servings across them and five more on unconfirmed days
- **THEN** the weekly rate is 2.8 and coverage is 10 of 14

#### Scenario: Zero is a reading
- **WHEN** the only confirmed day has no activity and zero consumption scores 100
- **THEN** the score is 100, and undoing confirmation leaves no score

#### Scenario: A day expires
- **WHEN** the last confirmed date falls outside the window
- **THEN** coverage is zero and the composite excludes the stat
