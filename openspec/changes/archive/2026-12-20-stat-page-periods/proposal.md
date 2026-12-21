## Why

On a stat's page, Day, Week and Month changed only the breakdown: the chart kept the Stats tab's rolling weeks. A composite's breakdown spread its members' actions scaled by weight, so Health showed Eat chocolate ×2 as −1 when Nutrition lost 2; the owner reads a composite through its members instead.

## What Changes

- Day, Week or Month and the arrows sit above the chart and choose one period for the whole page.
- The chart spans that period, to today at most: the week, the month, or for a day the seven days up to it.
- A composite's page shows no breakdown. Made of shows each member's change over the period beside its level.
- The rolling breakdown (Stats tab rows, assistant, `ot stats`) is unchanged.

## Capabilities

### Modified Capabilities

- `stats`: the page period drives the chart; a composite's page shows members' changes, not a breakdown.

## Impact

`web/src/app/goals/StatPage.tsx`, `StatBreakdown.tsx`, `StatParts.tsx`, `web/src/lib/statPeriod.ts` (`periodChange`), `web/src/lib/goalChart.ts` (`statChart` window). `docs/stats.md`. No data or server change.
