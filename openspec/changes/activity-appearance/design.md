# Design

## Context

`ActivityForm` omits appearance choices that `activityActions.ts` already accepts. `ActivityIcon` recognises only the small built-in icon set. `ActivityMaps` uses one chart palette regardless of activity. The existing `activityMaps` helper already computes the right levels and neutral days.

The main spec still describes tapping a row to log. The pending `activity-open-plus` delta, the code and the tests agree that the row opens the page and “+” logs. Preserve that split without replacing the pending delta.

## Goals / Non-Goals

Use one appearance across repeated rows and both maps. Keep amounts independent of colour and readable on a phone. Do not import habit completion states, change the grouping model or add a second source of appearance settings.

## Decisions

### D1. Share the Habits controls and rendering

Extract the colour and icon fields from `HabitForm` rather than copy their palette and picker. Give labels unique IDs. Initialise from `habit_icon` and `habit_color`. Save through `createActivity` or `updateActivity` with the existing `icon` and `color` inputs. On edit, compare each choice to its initial value and omit untouched choices. Send an empty string for an explicit reset. Cancel discards the draft.

Use `HabitTile`, `tileTitle` and `habitHue(activity)` without a project colour. This supports catalogue icons, avoids repeating a leading emoji and gives existing activities a stable hue without backfilling data. Keep the full name in accessible labels.

### D2. Aligned rows

Plan `Proposals/activity-appearance` under `web/src/proposals/` with “Aligned rows” and “Inset groups”. Both use small tiles, stronger names, muted serving and effects, and a trailing column of tabular amounts. Keep the timer and “+” as separate sibling buttons with visible focus and distinct touch targets. Let long text yield space before the amount or buttons. Use the same tile and name alignment in “Today” and “Yesterday”.

The maintainer chose “Aligned rows”: use `ListGroupHeader` and extra space before each stat rather than putting each group in a separate inset surface. This leaves more width for names.

Follow “One feature, one place”, “Close or Done” and “Words on screen” in `docs/design-patterns.md`. Keep appearance in the existing editor. No new pattern is needed. Keep one vertical scroller, at most two chrome rows and no new header actions. Add no task properties, sidebar destinations or shortcuts, staying below the limits of seven properties and six destinations.

### D3. Scope the colour scale to both maps

Pass the resolved hue from `ActivityPage` to `ActivityMaps`. Scope `data-hue` to the maps, not the whole page. Share a scale between the month grid and the year `Heatmap`: `bg-sunken` at zero and four progressively stronger mixes of the theme's hue tokens for positive levels. Keep future placeholders blank. Do not change shared charts or recompute amounts. A colour edit must repaint both maps even when totals have not changed.

## Risks / Trade-offs

- A pale first level can look empty. Compare low amounts with zero in both themes and retain the date and amount on focus and touch.
- Larger tiles can crowd long names. Compare grouped rows with and without a running timer at 390 px and 1280 px.
- Sharing controls can change Habits. Retain its existing defaults, keyboard behaviour and tests.

## Migration Plan

Ship as a web update. No schema, operation, dependency or server changes are needed. Rolling back the UI leaves saved fields and history intact.
