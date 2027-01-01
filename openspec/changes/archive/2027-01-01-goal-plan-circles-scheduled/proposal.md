## Why

A weekly or monthly habit linked to two goals showed its check-ins scheduled for this week as placed circles only on the goal whose plan put them there. On the other goal the circles stayed empty, as if nothing were scheduled, though the Calendar showed the days.

## What Changes

- A target habit's open check-in already on a day of the period is a placed circle on every goal the habit is linked to, whichever goal's plan or the Calendar put it there.
- The Plan tab counting is unchanged: a check-in planned on a goal still counts on that goal's circle, not twice.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: a placed circle is any open check-in on a day of the period.

## Impact

`web/src/lib/goalPlanLinks.ts` (`habitCircles`), its tests, the Goals guide.
