# Design

## Context

`ActivityPage` already reads daily totals for History. `HabitYear` uses the shared `Heatmap` with a 53-week window and localised labels.

## Goals / Non-Goals

Keep the maps in a separate component. Do not interpret a missing log as a missed habit.

## Decisions

- Pass History's totals into a pure date projection instead of recounting entries. Use the same scale for overlapping dates so a day looks consistent in both maps. No new data fields, ops or dependencies.
- The requested alternative is square days, not more bars. Follow the habit month grid and reuse the year chart with amount labels rather than habit states. Use the existing activity stories for review instead of a new `Proposals/activity-amount-maps` comparison.
- Follow “One feature, one place” and “Words on screen” in `docs/design-patterns.md`. Keep one vertical scroller with the year scrolling sideways. Add no chrome, task properties, navigation or shortcuts.

## Risks / Trade-offs

- An unusually large total can hide small amounts. Give every positive total a visible shade and use `amountText` for exact values.
- Calendar boundaries can shift dates. Use the app's civil dates and chosen week start, and omit future totals.
