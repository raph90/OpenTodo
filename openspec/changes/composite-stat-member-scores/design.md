# Design

## Context

`StatPage` receives all `StatView` objects for the same date and period. `StatDetail` receives only the selected view. `Members` uses stat records for titles and effects for weights and shares; neither contains the member's current score.

## Goals / Non-Goals

Show the same level as the member's own page. Do not recalculate it, cap it at 100, multiply by weight, or change any other screen.

## Decisions

- Pass the available stat views through the detail boundary. Match each direct member by its source ID, not by title or list order. Use `summary.level` for every kind, including nested composites.
- Reuse the header's score display rule: round a number, including zero; show `t('No reading')` for an absent level. Keep the share and controls in their existing row.
- Use the existing `CompositePage` story with all computed views. No new screen, pattern or controls. The number adds no chrome, task property, navigation destination, scroll region or shortcut.
- No writes, schema changes, new dependencies or remote requests.

## Risks / Trade-offs

A narrow row can crowd a long name. Let the name truncate before the score or controls disappear. Check at phone and desktop widths with permission to open the browser.
