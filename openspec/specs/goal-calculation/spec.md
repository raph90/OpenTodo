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
