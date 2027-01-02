## MODIFIED Requirements

### Requirement: Failed days
A Build habit SHALL offer Failed wherever it offers Skipped, including the board, page, calendar, phone, `log_habit`, REST and CLI. Failed SHALL set `completed_at`, `skipped` and `failed` together, advance a current occurrence like a skip and show a cross rather than a dash. Clear SHALL remove the mark. Older clients SHALL read the compatibility flag as a skip.

Failed SHALL break the streak and count as not kept in strength, the last seven days, trends and goals. Earlier scheduled days without a record SHALL still count as missed on Build. Skipped SHALL be neutral. Avoid SHALL offer Slipped instead of Failed. When the mode changes, a recorded failure or slip SHALL keep counting against that day under the new mode without rewriting history.

#### Scenario: Failed keeps the trend honest
- **WHEN** a daily habit was kept on Monday and Tuesday of last week, it is Tuesday, and this Monday is marked Failed
- **THEN** its week reads down 100%

#### Scenario: Skipped is excused
- **WHEN** the same Monday is marked Skipped instead
- **THEN** the week has no day due yet and shows no change

#### Scenario: Failed breaks the streak
- **WHEN** a daily habit was kept for five days and yesterday is marked Failed
- **THEN** its streak is 0, where a skip would have kept it at 5

#### Scenario: Failing today moves the habit on
- **WHEN** the owner marks today Failed on a daily Build habit due today
- **THEN** the habit is due tomorrow, today shows a cross, and nothing is added to Completed

#### Scenario: An older client
- **WHEN** a device without this change syncs a failed record
- **THEN** it shows the day as skipped, not done

#### Scenario: Through the assistant
- **WHEN** `log_habit` is called with `state: "failed"` for yesterday
- **THEN** yesterday's record is failed on Build or slipped on Avoid and the habit's streak counts it as a break

#### Scenario: A goal ignores skips
- **WHEN** a goal links a habit that was done two days, failed one and skipped one this week
- **THEN** the goal counts two kept of three

#### Scenario: Switching mode
- **WHEN** a habit with a recorded slip changes to Build
- **THEN** the day reads as Failed, and switching back to Avoid shows Slipped

### Requirement: Avoidance day states and streak calculation
Avoid SHALL treat an unmarked scheduled day through today as clean, never pending or overdue. Its day controls SHALL offer Slipped, Skipped and Clear for recorded outcomes, never Done, Tiny or Failed. REST, CLI and MCP SHALL accept `failed` as a synonym for `slipped`. Writes SHALL set the complete outcome on one occurrence without moving the series. The later write wins across devices. Neither a mark nor Clear SHALL create a check-in or activity serving.

| Scheduled day | Streak and strength | Goal and trend | Stat effect | Serving |
| --- | --- | --- | --- | --- |
| Clean, including after Clear | Extends and scores one after the day ends | Kept | Done | None |
| Skipped alone | No change | Excluded | None | None |
| Slipped | Breaks immediately and scores zero | Missed once | Missed once | None |
| Historical failure, even with skip or slip flags | Same as Slipped | Missed once | Missed once | None |

#### Scenario: Brand-new avoidance habit starts at 0 and ticks up after a clean day
- **WHEN** a daily avoidance habit starts on `2026-12-10` with no occurrence records
- **THEN** on `2026-12-10` its `current` streak is `0`, `pending` is `false`, `overdue` is `false`, and `2026-12-10` has state `done`
- **AND** on `2026-12-11` with no records its `current` streak is `1` and `kept` is `1` of `1`

#### Scenario: Logging a slip resets the streak and clearing restores it
- **WHEN** a daily avoidance habit started on `2026-12-07` has no records on `2026-12-07` through `2026-12-10` and a `slipped` record is logged on `2026-12-10`
- **THEN** on `2026-12-10` its `current` streak is `0`, `best` is `3`, and `2026-12-10` has state `slipped`
- **AND** when `2026-12-10` is cleared (record tombstoned), its `current` streak returns to `3`

#### Scenario: Logging a slip does not move the series anchor date
- **WHEN** a user logs a slip on `today` or any past scheduled day of an avoidance habit
- **THEN** the occurrence record is written with `slipped: true` and `completed_at` set
- **AND** the series' `due` date is unchanged so `firstDay` remains stable

#### Scenario: Two offline outcomes
- **WHEN** a skip with a later timestamp syncs with a slip for the same date
- **THEN** both devices show a single excused skip and remove the missed effect
