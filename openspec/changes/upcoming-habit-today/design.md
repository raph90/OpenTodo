# Design

## Context

The desktop and phone lists share `useListModel` and `ListGroups`. Upcoming includes tasks in its leading groups by start, deadline or due date. A group name alone does not identify a habit due today.

## Goals / Non-Goals

**Goals:** Reuse `ProjectHabitRow` and its guards for today's series. Keep other dates reachable in the same list.

**Non-Goals:** No changes to the recurrence engine, projections, query language, preferences, storage or ops. No dependency or migration.

## Decisions

1. Use the logical day from the list model and the local due date, not the group label or `inToday` alone. Both switches must be on. A habit with tomorrow's due date still needs its task controls when an earlier deadline brings it forward.
2. Only suppress a record due today when the filtered list includes the open series due today. Do this before grouping and selection, not in the renderer. Do not enable project-wide record hiding across Upcoming.
3. Keep the existing row layout and the project row's fallbacks for selection, nested children and editing. Reuse its permissions, menus, drag bindings and dialogs. No new shortcuts or screen patterns. The limits remain two header rows, seven task properties, six primary destinations and three scroll regions.

## Risks / Trade-offs

- After check-in the series may advance to a future date → verify the row returns to task controls without hiding a moved entry.
- Filters can exclude the series → test the remaining entry independently.
