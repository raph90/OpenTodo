# Proposal

## Why

The owner asked for the Goals page's rows to fold their subgoals, as composite stats fold their members on the Stats tab (2026-12-22).

## What Changes

- A fold chevron at the start of a goal row with subgoals; it hides or shows them without opening the goal.
- Unfolded until folded; the fold is the Goals sidebar's own (device-local `collapsedGoals`), so the two agree.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goal-editing`: folding subgoals on the Goals screen.

## Impact

Web only: `goals/GoalsScreen.tsx`, a test in `goals/goalsSidebar.test.tsx`. Reuses `lib/goalTree`'s fold state; no op, API or dependency changes.
