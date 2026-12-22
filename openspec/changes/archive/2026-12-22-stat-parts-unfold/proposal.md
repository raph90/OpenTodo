# Proposal

## Why

On a composite stat's page the owner cannot see what caused a change: members are listed with scores but cannot be opened or looked into (2026-12-22, e.g. Health).

## What Changes

- A member's name under "Made of" opens its page.
- A chevron beside each member unfolds it: a composite to its own members, recursively and top down; any other stat to its breakdown over the page's period.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: unfolding a composite's parts on its page. Added as its own requirement, because "Stats tab and a stat's page" is already modified by the open `stat-score-sort` and `stat-effects-dialog` changes.

## Impact

Web only: `goals/StatParts.tsx`, `goals/StatBreakdown.tsx` (a `heading` prop), a test in `goals/stats.test.tsx`. No op, API or dependency changes.
