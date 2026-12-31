# Proposal

## Why

A new habit has no selectable history before its first due date or record. People who already logged activities cannot confirm earlier dates without changing their schedule.

## What Changes

- Offer an optional "Start date" in "New habit", "Make it a habit" and "Edit habit".
- Allow earlier scheduled dates to be filled in individually without creating any check-ins on save.
- Preserve existing records and keep the task's planning dates separate from its habit history.
- Use the same history boundary in the app and existing server interfaces, including when a rolling stat checks for confirmed days.

This is the first step of `activity-logging-workflow`. It extends `habits-home`, `habits-assistant` and `habits-complete` in `ROADMAP.md`.

Out of scope: delaying a habit's first reminder, changing recurrence, filling whole months automatically, changing score formulas or moving anyone's data on deployment.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: optional start of history, eligibility for earlier check-ins and compatibility with existing schedules.

## Impact

Add a nullable task field to the op schema. Update the shared habit form, Go and TypeScript habit calculations, task writes and existing habit reads. No new route, dependency, mandatory environment variable or incompatible op change.
