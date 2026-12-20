# Proposal

## Why

A stat's page shows what changed it as one dense line over a rolling 1, 4 or 12 weeks. It is hard to read, and the owner cannot see what moved a stat on a given day, week or month.

## What Changes

- A **Breakdown** section at the top of a stat's page: Day, Week or Month (the calendar period, weeks from the preferred first day), arrows to step between periods, one row per source with its points, then the drift as Fading and the change.
- The same parts and rounding as the rolling breakdown; the stat calculation is unchanged.
- The Stats tab's opened row, the assistant's summary and `ot stats` keep the rolling breakdown.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: the period breakdown on a stat's page reads calendar periods as a list.

## Impact

Fork task `3ecae627-f18c-48d8-8b56-950e8cd35ceb`; owner agreed calendar periods, the configured week start, stepping and per-source rows (task `af418b9b`). Web only: `web/src/lib/statPeriod.ts`, `web/src/app/goals/StatBreakdown.tsx`, `StatPage`. No op, API or dependency changes.
