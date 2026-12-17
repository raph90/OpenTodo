# goal-calculation Specification

## Purpose
Explain goal calculations for the selected period and chart progress from dated habit and metric records.

## Requirements

### Requirement: Explain progress
A goal SHALL show its selected period's inputs, weights, contributions and rounded result on request.
#### Scenario: Unequal weights
- **WHEN** a completed item weighs three and an incomplete one weighs one
- **THEN** the calculation shows contributions of 75 and zero percentage points

### Requirement: Ongoing habit trend
An ongoing goal derived from habits and ongoing average or total subgoals SHALL plot cumulative weighted success using current rules and closed periods.
#### Scenario: First two days
- **WHEN** the only daily habit was kept then missed
- **THEN** the chart shows 100% then 50% without an invented initial zero

### Requirement: Average of entries
A manual average SHALL score the arithmetic mean of logged entries within the selected period against its start and target. An ongoing habit goal with ongoing average or total subgoals SHALL incorporate their dated readings at the configured weights.
#### Scenario: Daily ratings
- **WHEN** a subgoal records 7 and 9 on separate days against 10 from zero
- **THEN** its score moves from 70% to 80% without counting unlogged days

### Requirement: Daily rating from habits
A daily rating SHALL average observed days only. Each observed day SHALL use its manual mean or its configured baseline (default five), add the signed points of each fully completed linked habit once, then clamp to zero through ten. Skipped, tiny, partial, future and cleared check-ins SHALL NOT add points or create readings alone. Daily details SHALL identify the inputs.
#### Scenario: Positive and negative adjustments
- **WHEN** a salad adds 2.5 and alcohol subtracts 3 from a baseline of 5 on the same day
- **THEN** the day scores 4.5 and a second rating with an alcohol rule of minus one scores 4
#### Scenario: Undo and empty days
- **WHEN** a person clears the only contributing check-in and has no manual reading that day
- **THEN** the day disappears from the average and chart while a logged day scoring zero still counts

#### Scenario: Consistent scores across workspaces and resumed habits
- **WHEN** a linked habit is resumed or its final occurrence completes on the series
- **THEN** the personal rating counts each full day once across workspaces and keeps a single rule for that habit
#### Scenario: Convert a goal that already has links
- **WHEN** a goal with ordinary weighted links or contributing children becomes a daily rating
- **THEN** only the daily mean determines progress and ordinary links stay inactive

### Requirement: A goal's number comes from a measure
A goal measured by a number SHALL read it from one measure or one habit number. Its progress, chart, pace, Average and calculation panel SHALL read that measure's readings as they read the goal's entries before.

**Several readers.** Several goals MAY read the same measure. A reading recorded once SHALL reach all of them.

**Recording from the goal's page.** It SHALL record a reading of the goal's measure.

**Existing entries.**
- A goal that had its own entries SHALL read them as the readings of a measure made from them: same title, unit, direction and values.
- The measure SHALL be made by whichever device meets the goal first, with an id derived from the goal's id, so two devices doing it offline converge on one measure.
- Every progress, pace and Average result SHALL be unchanged.

**Offline:** this works offline and converges as the readings and the goal do.

#### Scenario: Two goals on one measure
- **WHEN** "Squat 90 kg by June" and "Squat 100 kg by December" both read Squat 1RM, and 85 kg is recorded
- **THEN** the first reads 85 of 90 and the second 85 of 100

#### Scenario: Existing goals keep their results
- **WHEN** "Save £5k" had entries summing to £3,200 and 64% progress before this change
- **THEN** after it, Save £5k reads a Savings measure holding the same entries, and still shows £3,200 and 64%

#### Scenario: Two devices upgrade offline
- **WHEN** a phone and a laptop both meet Save £5k offline for the first time after this change, and then sync
- **THEN** there is one Savings measure, and each entry is one of its readings, counted once

### Requirement: Average goals from activities
An Average goal SHALL be able to take its values from activities ("From activities"): each day's value is the sum, over the activities with an effect on the goal, of the day's total × the effect's amount.

- Group, combine, window, target and direction SHALL work as for any Average. A day with no logs SHALL count as 0.
- The goal's page SHALL show today's value against the target ("Today 420 / 600 kcal") above the Average's usual value.
- The goal's unit SHALL be the one the owner gives it.
- Choosing "From activities" in the goal form SHALL let the owner add effects from activities in place.
- The assistant, REST and `ot` SHALL report the same progress as the app.

**Offline and sync.** Values SHALL be worked out from logs and effects on each device, so they follow both as they sync.

#### Scenario: Treat calories a day
- **WHEN** "≤ 600 treat kcal a day" takes its values from activities, Chocolate has +5.3 per g and Takeaway +1,200, and the owner logs 45 g of Chocolate today
- **THEN** today's value is 239 kcal (rounded) and the goal is on target for today

#### Scenario: A week over
- **WHEN** "≤ £40 takeaways a week" groups by week with Sum, Takeaway has +£14, and the owner logs 4 Takeaways this week
- **THEN** this week's value is £56 and the goal shows it over target

### Requirement: Goals based on stats
A goal SHALL accept a live effort, measured or composite stat as its source for Reach a target, Latest value or Average. It SHALL read one level per available day from the inclusive start through the earlier of today and the deadline. Reach SHALL keep the best level in the target direction. Average SHALL use the arithmetic mean of available days within the selected window. Stat readings SHALL be read-only and computed offline.

#### Scenario: A deadline before a new record
- **WHEN** Strength reaches 75 during June and 90 in July for a June goal of 80 starting at zero
- **THEN** the goal and chart use 75 and do not award July’s improvement

#### Scenario: Average with a missing day
- **WHEN** Health has no reading on the first day and scores 60 and 80 on the next two
- **THEN** the three-day average is 70

#### Scenario: Source unavailable
- **WHEN** a linked stat is deleted
- **THEN** its goal has no readings and cannot accept manual entries

### Requirement: Direct task contributions
A goal SHALL allow a weighted link to an individual non-habit task. A completed task contributes its full weight and an open task contributes zero. Deleted tasks and removed links SHALL be left out. A project SHALL continue to contribute the fraction of its eligible tasks completed.

#### Scenario: Task and project
- **WHEN** a completed task has weight two and a half-complete project has weight one
- **THEN** progress is five sixths and reopening the task brings progress to one sixth

### Requirement: Explain grouping in the Average goal form

Wherever the goal form offers “Per” and “Within each”, each label SHALL have its own help. A person SHALL be able to read it offline by hovering, using keyboard focus or tapping, without changing either setting.

#### Scenario: Choosing a period

- **WHEN** a person opens help beside “Per”
- **THEN** it explains that the goal groups values by day or week and averages the results from those periods

#### Scenario: Choosing how to combine values

- **WHEN** a person opens help beside “Within each”
- **THEN** it explains that Total adds the values in one period and Average takes their mean instead

#### Scenario: An average from a stat

- **WHEN** a person chooses a stat whose daily readings do not offer grouping settings
- **THEN** neither grouping hint appears
