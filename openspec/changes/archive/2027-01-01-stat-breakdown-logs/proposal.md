## Why

A stat's Breakdown named what moved it but went nowhere: to see or fix the logs behind a row, the owner had to find the activity or habit by hand. The owner asked for the sources and logs to be visible and clickable through to activities and habits.

## What Changes

- On a stat's page, a Breakdown row opens its source: an activity or habit its page, a project or label its list, a task its panel, a measure (or the habit number or stat it reads) its page.
- An activity's row on a day unfolds instead, to that day's logs, newest first, each with its time, amount and note; a log opens the log dialog to edit it, and the last line opens the activity.

## Capabilities

### Modified Capabilities

- `stats`: the Breakdown's rows open their sources and an activity's logs.

## Impact

`web/src/app/goals/StatBreakdown.tsx`, a new `web/src/app/goals/breakdownSource.ts`, the Stats guide. No data, API or op schema change.
