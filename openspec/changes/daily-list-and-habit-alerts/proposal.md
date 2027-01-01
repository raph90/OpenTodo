# Proposal

## Why

Daily lists are harder to scan when metadata shifts, completed work looks like another active section and events cannot be folded. Creating a subgoal takes a detour, and phone reminders can arrive after a habit day has been settled.

## What Changes

- Offer "+" on an open goal row to create a contributing subgoal with that parent selected.
- Separate the built-in completed groups in projects and Today with a divider, shaded heading and checkmark.
- Align project names, estimates and dates in project task lists even when another row lacks a field.
- Silence remaining habit reminders for a completed, failed or skipped day without silencing future days.
- Group separate events under a foldable "Calendar" heading on Today and each Upcoming date. Timed events can stay inline only under "Time of day".

This improves the reminder behaviour used by `ios-shell` and `android-urgent-alarms` in ROADMAP.md. The list changes are fork improvements. Out of scope: creating projects from goals, changing progress formulas, replacing reminder providers, changing calendar sync or redesigning boards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `goal-editing`: create a subgoal from its parent row.
- `task-list-presentation`: distinguish completed sections and align metadata.
- `reminders`: suppress remaining alerts for a settled occurrence.
- `today-agenda`: fold event groups without duplicating timed entries.

## Impact

Goals, project lists, Today, Upcoming, phone schedules, in-app notifications and push delivery. Reuse existing records and controls. No new routes, dependencies, mandatory settings or op format changes.
