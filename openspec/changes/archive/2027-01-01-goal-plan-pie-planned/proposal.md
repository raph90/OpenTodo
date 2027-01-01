## Why

A week planned ahead showed no pie: the plan score counted only kept and missed items, so until a day passed there was nothing to score. The owner chose to see the pie from the first planned item, starting empty.

## What Changes

- The plan score becomes kept ÷ everything planned (kept, missed and still to come). A future week reads "0 of 3" with an empty pie, and fills as items are kept.
- The same count applies to month headings, the whole plan, the goals list and the Plan tab's tallies ("1 of 3 kept · 2 to go").
- A future week's heading no longer reads "3 planned" on its own: it reads "0 of 3" with the pie.

## Capabilities

### Modified Capabilities

- `goal-plans`: the plan score counts pending items.

## Impact

`web/src/lib/goalPlan.ts` (`planScore`, the week, month, plan and period tallies) and `web/src/app/goals/GoalPlan.tsx` (the week heading). No data or API change.
