# Proposal

## Why

The owner asked for the Activities page as a table like the projects table (2026-12-22): a row shows only today's total, so how often something happens this week or month, and whether it is rising, takes opening each activity.

## What Changes

- The Activities tab lists activities as a table: name, today, week, month, an eight-week trend line, labels and effects, then the tracking button and + at the row's end.
- Columns drop from the end as the table narrows; on a phone the row keeps the name (effects under it), today and its controls.
- `Sparkline` moves to `app/Sparkline.tsx` so the Habits chunk does not load the Measures tab for it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: the Activities tab as a table (an added requirement beside "Activities tab and an activity's page").

## Impact

Web only: `habits/activities/ActivitiesTab.tsx`, `app/Sparkline.tsx` (moved from `goals/MeasuresTab.tsx`, still re-exported there), a test in `activities.test.tsx`. No op, API or dependency changes.
