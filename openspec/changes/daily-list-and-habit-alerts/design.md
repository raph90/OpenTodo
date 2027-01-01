# Design

## Context

`GoalsScreen` owns creation; `GoalParents` edits links. Project tasks use `TaskRow`, while habits in the same list use `ProjectHabitRow`. Today and Upcoming share `AgendaEvents` but decide independently which entries are inline. `skippedHabitDay` and the server's `instanceQuiet` check a skip flag on an occurrence. That misses a completed day when the recurring series remains open. The phone delivery mechanism is unknown.

## Goals / Non-Goals

Keep the same task order, dates, permissions and sync format. Do not change reminder times, remove a recurring reminder, force an event preference or introduce a new screen.

## Decisions

1. Pass the chosen parent through the existing new goal dialog. Seed the new draft, not the stored goal. Use a sibling button, not a nested click handler. Keep the title and fold hit areas separate.
2. Style only the built-in completion group, keyed by its meaning rather than translated text. The maintainer chose a divider and shaded heading with a checkmark over shading every completed row.
3. Use the list's existing column visibility decisions for both task and habit rows. Reserve missing cells only at widths showing columns, rather than measuring text or creating dummy values. Verify the screenshot case with mixed duration, due time and missing date.
4. Resolve an alert against the relevant occurrence before delivery. Share the web rule between `reminderWatcher` and `shellPublish`; match it in `internal/push`. Preserve per-time checks, logical date boundaries and the next occurrence. Check stale scheduled notifications and the worker path. A device cannot know about another device's unsynced completion or retract a notification already read.
5. Keep the current inline event eligibility and event visibility rules. Add a shared fold around remaining rows in `TodayAgenda` and `UpcomingDayEvents`. Use local list fold keys scoped by view and Upcoming date, initially expanded. Don't fold the whole day.

Use existing group, row and form patterns from "The control for a setting" and "Words on screen". Show the chosen Done treatment and mixed rows in `Proposals/daily-list-and-habit-alerts` before UI edits and record the decision. No new shortcuts, destinations or scroll regions. Keep at most two chrome rows, seven default properties, six primary destinations and three scroll regions. No schema, dependency or container changes.

## Risks / Trade-offs

Check both `PhoneList` and desktop lists. Avoid additional full task scans in reminder delivery or row layout. Check focus after folding, selected day boundaries, long labels, narrow panes and mixed metadata.
