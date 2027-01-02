## Why

The owner wants to choose the order of goals on the Goals screen, by hand or by date, and does not want the goal tree in the sidebar. On the Habits screen, habits with no part of the day belong at the top rather than after the evening.

## What Changes

- Goals screen: a manual order (a grip to drag among siblings, Alt+Up and Alt+Down) and **Sort by date** in the page's menu, stored on the device.
- The sidebar no longer lists goals; the Goals screen keeps the nested, foldable tree.
- Habits screen: **Any time** is the first group. Today's habit pills keep the day's order.

## Capabilities

### New Capabilities

### Modified Capabilities
- `goals`: the sidebar tree is removed; the Goals screen's tree and its order are specified.
- `habits`: the Habits screen lists Any time first.
- `goal-editing`: the fold is no longer shared with a sidebar.

## Impact

`web/src/app/goals/GoalTreeList.tsx` (was `GoalsSidebar.tsx`), `GoalsScreen.tsx`, `Sidebar.tsx`, `lib/goalTree.ts`, `lib/goalActions.ts` (`moveGoalTo`, `stepGoal`), `lib/habitOrder.ts`, `app/habits/useHabitsModel.ts`, the Goals and Habits guides. No op schema change: `goal.position` exists.
