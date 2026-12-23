# Proposal

## Why

On the Stats tab an unfolded composite's members are inset only at the start, so their scores and charts line up with the composite's and read as peers (owner request, 2026-12-22).

## What Changes

- Members are inset at the end as well as the start, at each of the first three levels.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: members sit a level in on the Stats tab. Added as its own requirement, because "Stats tab and a stat's page" is already modified by the open `stat-score-sort` and `stat-effects-dialog` changes.

## Impact

Web only: `goals/StatsTab.tsx`, a test in `goals/stats.test.tsx`. No op, API or dependency changes.
