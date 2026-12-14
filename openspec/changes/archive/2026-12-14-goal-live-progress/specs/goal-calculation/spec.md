# Spec Delta

## MODIFIED Requirements

### Requirement: Average of entries
A goal with the **Average** metric SHALL be configured with a source (entered by hand, or a habit), a grouping (day or week, weeks starting on the person's week start), a combination within each group (total or average), a fill for a group with no value (skip, or a fixed number), a window (since start, or the last N weeks), a target with a direction (above or below), and an optional start (default 0). The calculation SHALL run on the device, offline, from synced records only:
1. Finished days and weeks SHALL count; today SHALL count once it has a value, and the current week SHALL count once including it moves the value toward the target's direction (up for Above, down for Below), or, when no week has finished, once it meets the target; a weekly total set to Below SHALL wait for the week to end. The current week SHALL be dated at its last day with a value. The fill SHALL never apply to today or the current week. A window of N weeks SHALL cover the last N weeks counted, or for daily grouping the last 7×N days up to today, or up to yesterday while today has no value. The window SHALL NOT reach before the goal's start date, or before its first value when it has none, nor after its target date.
2. Each day or week in the window SHALL take the total or the average of its values; one with no value SHALL take the fill, or SHALL be left out when the fill is skip.
3. The goal's value SHALL be the arithmetic mean of those days or weeks; with none, the goal SHALL have no value and score 0%.
4. The goal SHALL be **achieving** when its value is at or above the target (above) or at or below it (below).
5. Its score SHALL be `(value − start) ÷ (target − start)`, clamped to 0–100%, and SHALL be the progress a parent goal counts. A goal set to Below SHALL require a start above its target, and one set to Above a start at or below it. With no start date and no value the window SHALL be empty and the goal SHALL have no value.

#### Scenario: Daily ratings
- **WHEN** a goal entered by hand per day, averaged, skipping empty days, records 7 and 9 on separate days against 10 from zero
- **THEN** its score moves from 70% to 80% without counting unlogged days

#### Scenario: Pages a week over eight weeks
- **WHEN** a goal reads a habit's pages per week, totalled, fill 0, window 8 weeks, target above 100, and the last eight finished weeks hold 120, 90, nothing, 110, 100, 80, 130 and 70 pages
- **THEN** its value is 87.5 pages, it is not achieving, and its score is 87.5%

#### Scenario: Sleep with a default night
- **WHEN** a goal reads hours entered by hand per day, averaged, fill 6.5, window 4 weeks, target above 7.5, start 6.5, and the last 28 finished nights have 20 entries averaging 7.6
- **THEN** its value is about 7.29 hours, it is behind, and its score is about 79%

#### Scenario: An unfinished week does not count
- **WHEN** a weekly-total goal is opened on a Monday morning with nothing logged this week
- **THEN** the value is computed from finished weeks only and is unchanged from Sunday night

#### Scenario: An unfinished week does not count against the goal
- **WHEN** a weekly-total goal averaging 90 pages is opened on a Wednesday with 30 pages logged this week
- **THEN** the value is still 90, from finished weeks only

#### Scenario: A good week counts before it ends
- **WHEN** the same goal has 120 pages logged by Friday
- **THEN** this week joins the average at once and the value rises

#### Scenario: A young goal
- **WHEN** a goal with a window of 8 weeks started three finished weeks ago
- **THEN** its value is the mean of those three weeks

#### Scenario: Offline and across devices
- **WHEN** an entry is logged offline on one device
- **THEN** that device recomputes the value at once, and every device shows the same value once synced

### Requirement: A window for goals measured by linked items
A goal without a metric SHALL offer the same window (since start, or the last N weeks). With a window of N weeks its linked habits and contributing sub-goals SHALL be scored over the last 7×N days up to today within the goal's dates; linked projects and labels SHALL be scored as before. Its status SHALL compare progress with its success percentage when set. The Period switch's calendar periods SHALL behave as before; Whole goal SHALL mean the window.

#### Scenario: Healthy eating over four weeks
- **WHEN** a goal links three habits with a success target of 80% and a window of 4 weeks, and they were kept on 84% of their due days in the last 28 days
- **THEN** its progress is 84% and it shows as achieving, whatever happened before those weeks

## ADDED Requirements

### Requirement: Habit days in a goal score at once
A goal measured by linked habits SHALL count each due day of a habit as kept when it is checked in done or tiny, and as missed when it is missed or skipped, past days and today alike. A skipped day inside the person's current away period SHALL be left out. Today SHALL be left out until it is checked in or skipped. A habit with a weekly or monthly target SHALL use the person's week start and SHALL count a finished period as kept or missed by its target, and the current period as kept once its target is reached, left out until then. The score, status, chart and a parent goal's progress SHALL change on the next render after a check-in, offline too. The habit's own streak and strength SHALL be unchanged.

#### Scenario: Tonight's dinner
- **WHEN** a goal links "Eat a home-cooked dinner", which was not yet checked in today, and the person checks it in done
- **THEN** the goal's progress counts today as kept at once

#### Scenario: Skips count against the goal
- **WHEN** this week the habit was tiny on two days, done on one and skipped on three
- **THEN** those six days count as three kept of six

#### Scenario: Not yet checked in
- **WHEN** today has no check-in yet
- **THEN** today is not counted, and the goal's progress is what it was last night

#### Scenario: A weekly target met mid-week
- **WHEN** a habit with a target of 4 a week is kept for the fourth time on Thursday
- **THEN** this week counts as kept from Thursday; on Wednesday, with three, it was not counted
