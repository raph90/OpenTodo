## Why

The owner wants every stat's score at a glance, and a composite's parts likewise, coloured so weak areas stand out.

## What Changes

- The Stats tab shows a radar of the core stats above the list, in the list's order: one spoke per stat, its current score out along it (0 to 100), at most 12 spokes with the rest counted under it.
- A composite stat's page shows a radar of its parts, in the order of its Made of list.
- Each spoke and point is coloured by its score: green at 100 and over, amber at 66, red at 33 and below, mixed between.
- The names around the radar show the score and open the stat. Fewer than three stats draw no radar.
- Drawn as SVG in the app; no chart dependency.

## Capabilities

### New Capabilities

### Modified Capabilities

- `stats`: a radar on the Stats tab and on a composite's page.

## Impact

`web/src/lib/statRadar.ts` (geometry and colour, unit-tested), `web/src/app/goals/StatRadar.tsx`, `StatsTab.tsx`, `StatPage.tsx`, the Stats guide. No data change.
