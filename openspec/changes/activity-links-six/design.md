# Design

## Context

`writeOccurrencePlan` builds task writes separately from REST collection changes. `linkedCompletions` compares patches against stored tasks. `editActivityLog` replaces moved entries with new manual logs. `mergedHabitDays` filters out inactive links before checking for corrections.

## Goals / Non-Goals

**Goals:** Retain the source of a serving independently of its display date. Use one snapshot per transition and one atomic batch per action.

**Non-Goals:** No new write path, screen, dependency or op field. Keep ordinary manual habit logging and manual activity edits unchanged.

## Decisions

1. Pass all affected task patches, including checklist resets, through the existing linked planner under the tally lock before `ApplyStrict`. A second request could race another completion. Resolve task days from `completed_at` using the user's clock settings, and habit days from the occurrence or final due date.
2. Plan reverse check-ins against the explicit activity day for both `PlanLog` and `PlanAmount`. Do not change the default resolution of an overdue manual check-in.
3. Overlay draft tasks, tallies and instances before each transition rather than rereading the database alone. Carry `LinkedDates` through `changesOf`, `proposedOf` and `Registry.OpenProposal`, validating allowed date fields and values like other proposed dates. Never trust arbitrary patch keys from a follow-up.
4. Keep accepted and declined day sets with active local contributors beyond Undo trimming. Recover missing legacy dates from recorded servings, not mutable due dates. Reconcile corrections within Undo and Redo under the tally lock. Consider historical links only for removal. Check the terminal series when no occurrence row exists.
5. A tally's date is immutable. Keep the original source key on the replacement tally as `moved:<original date>:<original device>` rather than allocating a manual entry. Resolve retractions from source identity rather than display date. Keep the complete edit in one Undo entry.
6. The server already uses `countEntities` for both `remember` and other writes. On the device, count distinct keys using `entityKey` from `finalise`, rather than merging the draft early and losing the distinction between generated and direct edits.

## Risks / Trade-offs

- Overwriting manual progress → only retract changes attributable to the corrected source.
- Double acquisition of the tally lock → separate lock ownership from planning under a held lock.
- Unbounded local contributor state → remove metadata when its serving is no longer active, preserving Redo information in the history entry.

## Migration Plan

Read older Undo entries without requiring a new date field. No server migration. Rollback leaves existing op fields readable.
