# Design

## Context

`CheckInNote` writes `habit_value` on a day's habit record. `habitNumbers.ts` exposes that value to goals. By contrast, `measureActions.ts` writes `goal_metric_entry` rows for saved measures. A day alone cannot identify repeated check-ins.

## Goals / Non-Goals

Offer optional readings at each completed instance without changing existing goals. Do not copy old habit values, change the recurrence engine, or add prompts to habits with no links.

## Decisions

- Store settings as private links between a habit series and a measure, with an optional numeric preset. Do not put private measure references on a shared task. Add to the op schema; do not rename fields. Removing a link affects future suggestions only.
- Pass the completed instance's identity and effective date to a common check-in form. Use the individual tally or slot completion where available, not the day record for every instance. Keep the identity stable across retries of the same submission.
- Reuse measure parsing and validation. Commit selected `goal_metric_entry` rows in one undoable op batch, with stable IDs per submission and measure. Keep that batch separate from the check-in: cancelling or undoing readings must not undo the habit. Do not derive readings from current presets: subsequent edits must not change earlier readings.
- Put link settings inside the habit editor and show the reading fields only at check-in. Use labelled controls with normal keyboard navigation and a single scroll region for the form. Add no sidebar destination, shortcut, list header or default task property.

## Risks / Trade-offs

Day-level completion signals can miss intermediate tallies or prompt twice on the last tally. Test individual completion paths, not only the final day state. A measure deleted on another device must not be recreated by submitting a stale form. No new runtime dependency or service is needed.
