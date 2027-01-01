## Why

The owner wants every item in a goal's Breakdown to take them to that item: today the names are plain text.

## What Changes

- Each Breakdown item's name is a button: a sub-goal opens its goal page, a habit its habit page, a project or label its list, a task its panel, and the goal's number the measure, stat, habit or activities it reads.
- A number entered by hand on the goal stays plain text.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-editing`: Breakdown items open what they are.

## Impact

`web/src/lib/goals.ts` (items carry their link's `target`), `web/src/app/goals/breakdownLinks.ts`, `GoalPage.tsx`, the Goals guide. No op or API change.
