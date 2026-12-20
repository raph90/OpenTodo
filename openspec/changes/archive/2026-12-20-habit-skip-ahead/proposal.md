## Why

On the calendar, the owner right-clicked tomorrow's 8 am block of Lift at the gym, a habit with a weekly target, and chose Skip this day. The menu acts on today, so it skipped today and left tomorrow's block in place. The owner wants to mark a coming day skipped or failed ahead of time from its block.

## What Changes

- A habit's calendar block on a day after today offers only **Skip this day** and **Mark as failed**, which act on that block's occurrence on its own day, as Skip does on a repeating occurrence: a skipped record for that day, the habit moving on to its next date. A target habit does the same.
- The block of a habit due today or earlier is unchanged.

## Capabilities

### Modified Capabilities

- `habits`: Skip a day, ahead of time from the calendar.

## Impact

`web/src/app/calendar/habitBlockMenu.tsx`. No data or server change.
