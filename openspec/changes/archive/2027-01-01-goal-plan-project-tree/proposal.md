## Why

Planning from a project in Add to plan lists only the project's own tasks: its sub-projects' tasks cannot be planned without choosing each sub-project. The owner wants them as a tree under the project, folding at every level.

## What Changes

- Add to plan, planning from a project: the project's tasks, then each sub-project beneath it with its tasks, nested at every depth, each foldable; folds kept on the device.
- The find field filters the whole tree, showing the branches with a match unfolded.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goal-plans`: Add to plan lists a project's sub-projects as a tree.

## Impact

`web/src/app/goals/PlanProjectTree.tsx` (new), `GoalPlanPanel.tsx`, the Goals guide. No op, API or Calendar change.
