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
