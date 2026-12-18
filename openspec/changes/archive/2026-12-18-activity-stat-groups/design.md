## Context

The catalog and day totals currently share an ordered activity list. Its effects helper excludes zero amounts: correct for points, but it would hide holds.

## Goals / Non-Goals

Let someone log from any affected stat's group. Do not change effect editors, chip rows, scoring or day totals.

## Decisions

- The owner chose every affected stat over the first stat only. Deduplicate by activity and stat ID, never by title.
- Derive membership from local rules. A hold counts only on a measured estimate, as on the stat page. Do not infer indirect composite or measure effects.
- Keep the choice on the device like the Habits tab. Use the switch from “The control for a setting” in `docs/design-patterns.md` and existing list group bars rather than a new pattern or proposal screen. The grouping control takes one row in the catalog below the existing header; it adds no sidebar destination, row property, shortcut or scroller.

## Risks / Trade-offs

A repeated activity could look like two different logs. Both copies use the same row actions and show the same current total. Day totals still use the original list. No data model changes or dependencies.
