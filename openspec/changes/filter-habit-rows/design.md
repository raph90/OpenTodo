# Design

## Context

`FilterView` groups draft results. `SavedViewView` also supports nesting and manual order. Both feed `QueryResults`, but build keyboard and bulk rows before rendering. See the proposal for scope.

## Goals / Non-Goals

**Goals:** Keep visible rows, group counts and selection in sync. Reuse the project row without duplicating its check-in logic.

**Non-Goals:** Do not change the filter engine, saved queries, other routes or storage. No migration, new fields, ops or dependencies.

## Decisions

1. Apply a pure list projection to matched tasks before nesting and folding. Use the matching series IDs and `isOpenHabitRecord` rather than looking up every series in the database. Filtering during render alone would leave invisible keyboard stops and bulk targets.
2. In `QueryResults`, reuse the lazy `ProjectHabitRow` and existing bulk and drag bindings. Keep ordinary rows during selection and for nested rows or parents needing a fold. Respect viewer permissions. Do not duplicate the habit menu, dialogs, tally subscriptions or date logic.
3. Reuse the existing row pattern without changing layout. No new shortcuts, chrome, properties, destinations or scroll areas: the limits remain two header rows, seven properties, six primary destinations and three scroll regions.

## Risks / Trade-offs

- A query matching only a moved or completed entry could lose it → test the matching set, not the full snapshot.
- One habit can appear in several label groups → keep group-specific keys and verify a single dialog opens.
- Saved order and nested folds could break → preserve the existing row bindings and test both paths.
