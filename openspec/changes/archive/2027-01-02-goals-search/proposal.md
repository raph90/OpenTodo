## Why

The owner looked for a goal with Cmd+K and found nothing: Search lists tasks, projects, labels, people, events, views and settings, but never goals.

## What Changes

- While Goals is on, Search lists the user's goals under **Goals**: open ones, then done ones; a sub-goal shows its parent goals as secondary text. Picking one opens its page. Goals off, none are listed.

## Impact

- `web/src/app/palette/index.ts` (entries), `usePaletteEntities.ts` (rows, gated by the Goals switch), `entries.ts` (the kind's heading and icon). Local data only.
