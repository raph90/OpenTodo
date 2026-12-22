## Why

A task can count as an activity and move stats when it is done, but the task page didn't show it. The activity link was hidden in the header's actions menu. A stat's points for a task could only be set from the stat's page.

## What Changes

- A task page shows an **Effects** line when completing the task logs an activity or moves stats. It names the activity and each stat with its points ("+5 Energy"). A part opens its editor.
- The task page’s **Add** menu gets an **Effects** group: **Activity** (while Habits is on, for a task that isn’t a habit) and **Stat** (while Goals is on and a stat exists). Each opens its editor.
- One **Effects** dialog on the task: the activity picker, and the task's stats with editable points, Remove and Add. The panel, the task page and the phone task page show the same Effects.
- **Link activity…** leaves the header's actions menu: Add → Activity replaces it.

## Impact

- Web: `app/task-detail` (useTaskEffects, EffectsLine, TaskEffectsEditor, taskEffects, Facets, useTaskFacts, TaskTimeline, TaskActionsMenu, taskDialogs).
- No schema, server or sync change: the same `effect` rows (`source_kind: 'task'`).
- Docs: `docs/activities.md`.
