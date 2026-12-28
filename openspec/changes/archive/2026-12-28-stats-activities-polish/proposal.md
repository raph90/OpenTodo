# Proposal

## Why

Reviewing the Stats and Activities screens on a demo, the owner asked for a few changes: a card when pointing at the radar, a Stats list whose rows line up at both ends, an Activities table with one header and quieter sections, and Activities on a phone that keeps whole names.

## What Changes

- Stats radar: hovering with a mouse picks the nearest spoke and shows a card with the stat's score, band and change.
- Stats list: no empty fold column; a composite's fold stands where a stat's icon is; members sit in from the start only, so every score and chart lines up.
- Activities table: the column names stand once above the groups, sticky, with an inset rule; group headings give a count; totals align to the end.
- Activities on a phone: the name and a menu (log, log an amount, tracking, schedule), names wrapping.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: the radar's hover card; members' alignment and the fold's place.
- `activities`: the table's header and the phone row.

## Impact

Web app only: `StatRadar.tsx`, `StatsTab.tsx` and `ActivitiesTab.tsx`. No server, API, op schema or storage change. No ROADMAP.md item applies.
