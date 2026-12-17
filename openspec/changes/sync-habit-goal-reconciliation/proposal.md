## Why

The release sync brings two representations of subgoal weight and two overlapping check-in workflows. Existing relationships and private readings must survive without duplicate prompts or writes.

## What Changes

- Give each parent–child relationship its own weight. New relationships start at one.
- Edit manual goal entries in place. Manage shared readings at their source instead.
- Collect an amount and optional linked readings in one check-in, including below-target additions. Keep overdue check-ins on the day they happen.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `goal-calculation`: relationship weights.
- `measures`: ownership and editing of readings.
- `habits`: combined additions and undo; preserve today's overdue check-in.

## Impact

Web goal and habit screens and their local actions. No new dependency, route or mandatory setting. No roadmap milestone changes; this reconciles shipped behavior during the release sync. Stats, daily rating formulas and unrelated screens are out of scope.
