# Design

## Context

The device loop collects task patches. `applyChanges` assumes both planners have already expanded them. `commitBatch` therefore skips `linkedChanges`, which also collects the habit days for `rememberCheckIns`.

## Goals / Non-Goals

Keep review free of writes. Keep the existing proposal format and local history model. Do not expose activity tools to the model or change task splitting.

## Decisions

1. Expand device changes with the local link planner before review, not on confirmation. Count linked changes against the proposal limit. Mark generated items locally so that later turns do not treat them as direct requests. Keep server proposals on the existing path.
2. Derive check-in groups from accepted task servings and related habit changes before writing. Record the generated rows for a new day or inherit a matching day's inverse through `rememberCheckIns`. Replanning at confirmation could create changes the user never saw.
3. Use existing op fields and local undo entries. No migration or new dependency is needed.

## Risks / Trade-offs

- Repeated planning could duplicate effects. Test the reviewed IDs and final totals.
- A manually completed habit could look shared. Only inherit from an active generated group whose completion clock still matches.
