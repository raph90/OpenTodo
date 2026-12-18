# Proposal

## Why

Goal progress charts join readings with straight segments. A smooth line can make the trend easier to follow, provided it never suggests a peak or dip between readings.

## What Changes

- Smooth the progress line between existing points in the shared Goals detail chart. Match the fill to the line.
- Keep each plotted reading, its date and its accessible description. Keep target, pace and mean lines straight.
- Out of scope: list sparklines, the Stats comparison chart, new observations, forecasts and changes to scoring.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goal-calculation`: define how the chart connects existing progress points.

## Impact

The goal, measure and stat detail pages reuse `GoalChart`. No data, API or dependency changes. This addresses fork task `2f60cc28-4f09-4664-9f29-9726e10c14a9`; no upstream roadmap item.
