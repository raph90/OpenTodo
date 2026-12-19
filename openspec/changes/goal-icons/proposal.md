# Proposal

## Why

Goals already store an optional icon, but people cannot choose one in the goal form or see it beside the title. An icon helps distinguish goals at a glance, as it does for stats.

## What Changes

- Let people choose, replace or clear a catalogue icon when creating or editing a goal.
- Show the chosen icon beside the goal title in lists, navigation, the goal page and trackers. Leave goals without an icon as they are.
- Exclude colour controls, new artwork, progress changes and navigation changes. This fork request has no matching `ROADMAP.md` item.

## Capabilities

### New Capabilities

- `goal-icons`: optional goal icons in the web app.

### Modified Capabilities

None.

## Impact

The web goal form and title displays reuse existing controls and the synced goal field. No new dependencies, API changes or migrations.
