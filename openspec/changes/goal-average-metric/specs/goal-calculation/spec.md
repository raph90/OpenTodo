# Spec Delta

## MODIFIED Requirements

### Requirement: Average of entries
A goal with the **Average** metric SHALL be configured with a source (entered by hand, or a habit), a grouping (day or week, weeks starting on the person's week start), a combination within each group (total or average), a fill for a group with no value (skip, or a fixed number), a window (since start, or the last N weeks), a target with a direction (above or below), and an optional start (default 0). The calculation SHALL run on the device, offline, from synced records only:
1. Only finished days and weeks SHALL count; today SHALL count once it has a value, and the current week SHALL count only once it is finished. A window of N weeks SHALL cover the last N finished weeks, or for daily grouping the last 7×N finished days. The window SHALL NOT reach before the goal's start date, or before its first value when it has none, nor after its target date.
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

#### Scenario: A young goal
- **WHEN** a goal with a window of 8 weeks started three finished weeks ago
- **THEN** its value is the mean of those three weeks

#### Scenario: Offline and across devices
- **WHEN** an entry is logged offline on one device
- **THEN** that device recomputes the value at once, and every device shows the same value once synced

## ADDED Requirements

### Requirement: Average from a habit
An Average goal whose source is a habit SHALL read, for each day, the number recorded on that day's check-in for a measured habit, or the day's amount for an amount habit. A kept day without a number SHALL count as a day with no value. Days the habit does not repeat SHALL be left out for daily grouping, whatever the fill. Changing a check-in, its number or the day's amount SHALL change the goal's value on the next render, offline too. The goal page SHALL list the habit's days with their numbers, read-only, with a link to the habit, in place of the goal's own metric history. A goal whose habit is deleted SHALL show no value and say so.

#### Scenario: Pages logged at check-in
- **WHEN** "Read in bed" is checked in with 32 pages and a goal reads its pages per week
- **THEN** this week's total includes 32 once the week is finished

#### Scenario: Weekdays-only habit
- **WHEN** a daily-grouped goal with fill 0 reads a habit that repeats on weekdays only
- **THEN** Saturdays and Sundays are not counted as zero

### Requirement: A window for goals measured by linked items
A goal without a metric SHALL offer the same window (since start, or the last N weeks). With a window of N weeks its linked habits and contributing sub-goals SHALL be scored over the last N finished weeks within the goal's dates; linked projects and labels SHALL be scored as before. Its status SHALL compare progress with its success percentage when set. The Period switch's calendar periods SHALL behave as before; Whole goal SHALL mean the window.

#### Scenario: Healthy eating over four weeks
- **WHEN** a goal links three habits with a success target of 80% and a window of 4 weeks, and they were kept on 84% of their due days in the last four finished weeks
- **THEN** its progress is 84% and it shows as achieving, whatever happened before those weeks

### Requirement: Older average metrics are read as Average
A goal stored with the metric type Average of entries, Running average or Daily rating SHALL be calculated and shown as an Average goal without any data being written: Average of entries as per day, averaged, skip, since start; Running average as per week, averaged, skip, with its window, target, direction and start; Daily rating as per day, averaged, skip, start 0, target 10. Their entries SHALL be kept. Saving the goal's form SHALL write the Average fields. Habit points rules SHALL have no effect and SHALL not be shown.

#### Scenario: A daily rating keeps its score
- **WHEN** a Daily rating goal has entries of 7 and 9 on two days and no habit points
- **THEN** it shows as an Average goal with a value of 8 and a score of 80%

#### Scenario: Habit points no longer count
- **WHEN** a Daily rating goal had a habit worth +2 and that habit is checked in
- **THEN** the goal's value is unchanged by the check-in

### Requirement: The Average goal's page
While Goals is on, an Average goal's page SHALL show its value against its target with the unit ("87.5 / 100 pages", durations as hours and minutes), **Achieving** or **Behind** in place of pace, and a chart of the value at the end of each finished day or week in the window against a target line, with each day's or week's own number as a point. The form SHALL show the Average settings only for the Average type, and every setting SHALL be operable by keyboard alone and work offline.

#### Scenario: Read the reading goal
- **WHEN** a person opens the pages goal of the first scenario
- **THEN** the page shows 87.5 / 100 pages, Behind, and eight weekly points with the zero week plotted at 0

## REMOVED Requirements

### Requirement: Daily rating from habits
**Reason**: The 0–10 daily rating with a baseline and habit points is replaced by the Average metric: habits now record real numbers (`habit-measure`), and a goal reads them with a configurable fill for empty days.
**Migration**: Existing Daily rating goals are read as Average per day, averaged, skipping empty days, start 0, target 10, so their score is unchanged except for habit points, which no longer apply. People who relied on points can measure those habits instead.
