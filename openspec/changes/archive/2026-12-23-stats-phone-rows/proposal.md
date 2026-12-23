## Why

On a phone the Stats tab breaks each row in two: the name, band and change on one line, the score and sparkline wrapped to a second line far right, with an empty gap between. A composite three deep (Health > Strength > Squat) puts its member left of its own tick, and a long name is cut to a few letters. The owner's screenshot of 23 December shows all three.

## What Changes

- Every stat row keeps to one line at every width: the name and band on the left, the score, sparkline and breakdown chevron on the right. Nothing wraps under it.
- On a phone the name may take two lines, the sparkline is narrower (48 px) and the arrow after the name goes, since the whole name opens the stat.
- In a list where any stat has members, and in every list of members, a row without members keeps an empty fold column, so ticks line up and a member always starts right of its composite.
- Members sit in by 12 px from each edge on a phone (24 px wider), still the same at each of the first three levels.

## Capabilities

### Modified Capabilities

- `stats`: "Members sit a level in on the Stats tab" gains the one-line rows and the fold column.

## Impact

- `web/src/app/goals/StatsTab.tsx` (`StatRow`), `web/src/app/Sparkline.tsx` (an optional width class).
- Tests: `web/src/app/goals/stats.test.tsx`.
- No data, sync, API or docs change.
