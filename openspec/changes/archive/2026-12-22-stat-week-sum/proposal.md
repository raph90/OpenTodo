# Proposal

## Why

On a stat's page, a month's week reads its whole change, drift included, while the rows it opens to list only actions, and the period's Fading below repeats the drift. A week with two +1 actions and −3 of fading read −1 above its two +1 rows (owner's Caoimhe stat, 2026-12-22).

## What Changes

- A month's folded week reads the sum of the rows it opens to; the drift stays in the period's Fading only, so the weeks and Fading add up to the change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: the week figure in a month's period breakdown.

## Impact

Web only: `web/src/app/goals/StatBreakdown.tsx` and its test. No op, API or dependency changes; the stat calculation is unchanged.
