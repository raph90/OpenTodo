## Why

The owner found the Activities table hard to read when grouped by section: Today's column stood empty under its name whenever nothing was logged, and the column names were not repeated in each section. They asked for each section to name its columns under its heading.

## What Changes

- Today reads a dash when nothing is logged, like Week and Month.
- Grouped, each group names the columns under its heading.

## Capabilities

### New Capabilities

### Modified Capabilities

- `activities`: Activities as a table — today's empty cell reads a dash; each group names its columns.

## Impact

`web/src/app/habits/activities/ActivitiesTab.tsx` and its test. No data or sync change.
