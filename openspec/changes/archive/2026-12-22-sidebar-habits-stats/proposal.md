# Proposal

## Why

The owner reaches Habits, Activities and Stats by switching space at the top of the sidebar first, and Stats sits in another space than Habits: too many clicks (2026-12-22). The Tasks sidebar's primary destinations are at the interface budget's six.

## What Changes

- A foldable **Habits and stats** group in the Tasks sidebar (owner's choice over More or merging spaces), listing Habits, Activities and Stats as their spaces are on.
- Stats in the Habits space's list, Habits and Activities in the Goals space's list, so each is one click from anywhere.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: sidebar entries for Habits, Activities and Stats outside their own space.

## Impact

Web only: `Sidebar.tsx`, `goals/GoalsSidebar.tsx`, `useSidebarGroups.ts`, tests in `sidebarSpace.test.tsx`. No primary destination is added (budget unchanged). No op, API or dependency changes.
