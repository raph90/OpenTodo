## Why

The owner wants to say what a stat is when they know it, to log something that happened once and see what it did without it getting a page and a place in the list, and to read a stat's week by day and its month by week. Smaller fixes from the same review: the breakdown ran full width on a desktop and did not name a habit's outcome, Activities had no entry in the Habits space's sidebar, the phone's Today still drew habit cards under the Habits row, and an activity map's least shade could not be told from an empty day.

## What Changes

- Set level on an effort stat: a value and a day; the level fades back from there (new `goal_metric_entry.stat_id`, additive).
- Log a one-off: a name, a day and signed effects, saved as an activity marked `habit_one_off` (additive), logged once, counted everywhere a log counts and offered nowhere.
- A stat's breakdown: a week by day, a month by foldable weeks, habit outcomes named, a reading column wide.
- Sidebar: Activities under Habits in the Habits space.
- Phone Today: the Habits row without habit cards.
- Activity maps: a contrast-checked shade ramp per palette colour.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `stats`: Setting an effort stat by hand; Period breakdown.
- `activities`: One-off activities; Activity amount maps.
- `phone-ui`: Habits as one row on Today.
- `app-shell`: Sidebar spaces.

## Impact

Web `lib/statLevel.ts`, `lib/statPeriod.ts`, `lib/activities.ts`, `lib/activityActions.ts`, `app/goals`, `app/habits/activities`, `index.css`; Go `internal/stats` (`LevelsSet`), `internal/agenttools`, `internal/habits`; op schema (two additive fields); shared `statLevel.vectors.json`.
