# Proposal

## Why

The activity editor offers neither the icon promised by the Activities spec nor a colour, even though activity writes already support both. A familiar tile and clearer rows would help people find an activity, read today's total and recognise its history.

## What Changes

- Offer the Habits icon catalogue and colour palette when creating or editing an activity, including automatic choices.
- Show the same tile in the list and daily summaries. Align names and totals, separate stat groups and keep the existing log and timer buttons distinct.
- Shade positive amounts on both existing maps with the activity's colour. Keep empty days neutral.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: specify appearance choices, readable grouped rows and the colour scale on the month and year maps.

## Impact

This fork improvement addresses task `23eb3535-f0ba-456d-bd90-e8c33b12bb3c`. No `ROADMAP.md` item covers it. It affects the web editor, Activities tab, activity page and guide. It reuses existing task fields and operations without new dependencies or configuration.

Out of scope: changes to grouping rules, logging gestures, timer behaviour, amount calculations, Habits chips, other charts, native screens or public APIs.
