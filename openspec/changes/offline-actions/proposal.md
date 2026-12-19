# Proposal

## Why

An action can look wrong when the editor blocks Undo, the viewer changes time zones or another device has not synced. A checklist can also miss a child completed in the same selection. These five fixes support “The device is the source of truth” and the `habits-home` and `accessibility-aa` items in `ROADMAP.md`.

## What Changes

- Let people undo an effect removal inside the “Effects” dialog by keyboard or touch. Keep the existing offer for measured stats outside it.
- Keep both direct activity logs from offline devices, but fill a linked habit's remaining daily amount once. Preserve manual increments and Undo.
- Show the same habit day in check controls, project rows, the board, the Today strip, notes and progress. Count targets on the logical day. Preserve the original occurrence across clock changes.
- Carry urgency in Web Push so an urgent reminder can sound before the browser has synced the reminder. Respect “Reminder sound” for ordinary reminders.
- Reopen eligible children after considering the whole selection when completing a recurring checklist. Restore the original state with one Undo.

Out of scope: task-generated activity check-ins, REST occurrence actions, reset logs, native alarms, changes to recurrence rules and the separate activity press tests in `c75998b5a`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: Undo inside the modal editor.
- `activities`: one daily fill from concurrent direct logs.
- `habits`: separate the viewer's day from the stored occurrence.
- `reminders`: allow urgency in the restricted push payload and use it before sync.
- `recurring-tasks`: make checklist rollover independent of selection order.

## Impact

The web app changes its editors, day calculations, activity and bulk planners, Undo handling and push worker. Go changes cover direct activity writes and the push scheduler. The push metadata and optional `habit_tally.activity_restore` field are additive. No new route, dependency, required setting or data migration.
