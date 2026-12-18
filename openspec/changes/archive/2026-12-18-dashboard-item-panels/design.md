# Design

## Context

`DashboardView` reads `view.panels` in order. `setPanels` validates additions and writes that field through an op. Both web and REST currently resolve each entry as a saved list view. Goal, measure, stat, project and activity detail routes already exist.

## Goals / Non-Goals

Keep old dashboards readable without migration. Store references, not copies of personal data. Do not introduce a preferences field or a second layout for personal dashboards.

## Decisions

- Keep bare view IDs for list panels. Use a known kind prefix and item ID for new cards. Decode only the first separator because some measure IDs contain a colon. Keep the existing size bound and whole-field merge rather than maintaining order across two arrays.
- Resolve each reference in the current user's accessible local data. Respect feature switches and the dashboard's workspace for projects. Use the same values and units as the item's page; a missing reading is not zero. Do not fetch or persist chart data.
- Offer grouped choices in the dashboard's existing panel picker. Render a focusable card in the existing responsive grid; reuse the current reorder and remove actions. Item cards never participate in task selection or accept drops. Use the existing keyboard-open command when focused.
- The maintainer chose cards beside task views rather than a new home or a global pin. This follows “One feature, one place” in `docs/design-patterns.md`. No layout or chrome change: no added sidebar destination, scroller, task property, shortcut or header row. Show this state in `Proposals/Dashboard item panels`.

## Risks / Trade-offs

- An older client can treat a new reference as a removed view. Keep the reference opaque and removable; do not strip it when changing other panels.
- Names or values can leak through a stale card. Resolve only currently visible items. If unavailable, show a generic removable placeholder, not cached content.
- A mixed dashboard must round-trip through sync and export. Validate new reference kinds without weakening existing checks for nested dashboards, inaccessible records or duplicate entries.

## Migration Plan

No schema migration, new service or dependency. Existing panel lists remain valid. Rolling back leaves old list panels readable; older clients cannot render item cards.
