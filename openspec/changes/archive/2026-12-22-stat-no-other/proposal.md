## Why

A stat's breakdown showed an "Other" row: each action was rounded to whole points, so actions worth less than half a point vanished and their points, with the rounding left over, were summed as Other. The owner asked to see exactly what moved the stat.

## What Changes

- The app's breakdowns (a stat's page by day, week and month, and the line under an opened row on the Stats tab) show every action's points to tenths, however small.
- The rounding left over is shared across the rows (largest remainder at a tenth), so the rows and Fading add up exactly to the change, also shown to tenths. No Other row.
- The assistant's summary and `ot stats` keep whole points and their `other` field (additive output, unchanged).

## Capabilities

### New Capabilities

### Modified Capabilities
- `stats`: the period breakdown shows tenths and no Other in the app.

## Impact

- `web/src/lib/apportion.ts` (new), `web/src/lib/statComposite.ts` (the breakdown carries its change), `web/src/app/goals/StatBreakdown.tsx`, `web/src/app/goals/StatParts.tsx`.
