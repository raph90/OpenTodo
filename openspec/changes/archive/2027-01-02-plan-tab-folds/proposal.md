## Why

The Plan tab should show what each goal needs at a glance. In Day and By day, rows a goal's projects or labels put there did not say which goal they were for. In Week and Month by goal, a goal's items were one list with a day note on each row, and neither goals nor days could be folded.

## What Changes

- Every row by day (and in Day) names the goals it is on, linked items included.
- By goal, a goal's items sit under day headings, and each goal folds to its heading and figures.
- By day in Week and Month, each day folds: today and later start open, earlier days folded.
- Folds are remembered on the device; while planning or dragging, everything is open.

## Impact

- `web/src/app/goals/PlanTab.tsx` only; the fold choices share the stored week folds (`ot.plan-tab.folds`) with `day:` and `goal:` keys.
