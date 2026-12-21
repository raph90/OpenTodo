## Why

A task can count as an activity and move stats when it is done, but the task page didn't show it. The activity link was hidden in the header's actions menu. A stat's points for a task could only be set from the stat's page.

## What Changes

- A task page shows an **Effects** line when completing the task logs an activity or moves stats. It names the activity and each stat with its points ("+5 Energy"). A part opens its editor.
- The task page’s **Add** menu gets an **Effects** group: **Activity** (while Habits is on, for a task that isn’t a habit) and **Stat** (while Goals is on and a stat exists). Each opens its editor.
- A new **Stats** dialog on the task lists the task's stats with editable points, removes one, and adds one.
- **Link activity…** leaves the header's actions menu: Add → Activity replaces it.

## Impact

- Web: `app/task-detail` (EffectsLine, TaskStatEffects, taskEffects, Facets, TaskTimeline, TaskActionsMenu, taskDialogs).
- No schema, server or sync change: the same `effect` rows (`source_kind: 'task'`).
- Docs: `docs/activities.md`.
