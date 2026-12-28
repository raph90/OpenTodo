## Why

Notes link to notes, tasks and projects with `[[`. The owner plans and reviews in notes, and wants to name the goals, stats, measures and activities those plans are about, the same way.

## What Changes

- Four more link targets: a goal (`?goal=<id>`), a stat (`?stat=<id>`), a measure (`?measure=<id>`) and an activity (`?activity=<id>`, the activity's task id).
- The `[[` picker offers goals, stats and measures while Goals is on, and activities while Habits is on, grouped after projects. An activity is offered as an activity, not as a task.
- A link to one reads as its current title with its own mark (flag, chart, trend line, activity) and opens its page: the goal, the stat or measure in Goals, the activity in Activities. A deleted one reads muted, as other links do.
- The Go scanner (`internal/notelinks`) and the web one read the new addresses from the shared vectors; the MCP `get_note` links list names them, with their titles.

## Out of scope

- Linked references on goal, stat, measure and activity pages.
- Unlinked mentions and the connections graph for the new kinds.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `note-links`: links to goals, stats, measures and activities.
