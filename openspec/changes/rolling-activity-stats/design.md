# Design

## Context

`goalAverage.ts` already groups activity amounts, but a goal can shift its end date and fill empty days. `statLevel.ts` averages measure balances, not changes. Neither distinguishes a confirmed zero from an incomplete day.

## Goals / Non-Goals

**Goals:** Derive daily history locally and on the server from the same inputs. Make setup repeatable through MCP.

**Non-Goals:** No synthetic readings, new stat kind, nutrition presets or live migration.

## Decisions

1. Extend `stat` with nullable `activity_id` and `confirmation_habit_id`, plus `window_days` (14) and `rate_period` (day or week). Reuse `zero` and `hundred`. An activity replaces `measure_id`, not the stat kind. Save one source, clearing incompatible fields. Treat conflicting synced sources as no reading. Existing records default to the current calculation.
2. Reuse daily activity totals and habit day states rather than counting logs or creating a goal per category. In `web/src/lib` and `internal/stats`, slide a sum and day count across local dates. Include enough prior days for the first chart point. Preserve gaps rather than carrying forward a stale level. Share test vectors for both engines.
3. Extend the existing editor in place using "Settings are rows" from `docs/design-patterns.md`. Show rate settings instead of estimate controls and coverage beside the reading. No new screen, navigation, scroll region, shortcut or task property. Keep list chrome within two rows, sidebar destinations within six, task properties within seven and scroll regions within three. Compare confirmed, incomplete and empty states in `Proposals/rolling-activity-stats` before any layout change.
4. Extend `list_activities` with section metadata and `create_activity` with a section ID. Add `update_activity`, `create_stat` and `update_stat` under the agent write gate. Use `create_tasks` with a daily calendar rule and `habit: true`. Validate the resulting configuration before applying one undoable batch per call. Group membership edits by ID rather than rebuilding the composite. Use the existing MCP endpoint, not new REST routes.

## Risks / Trade-offs

- Sparse logs can exaggerate a weekly rate. Display the denominator even for one day.
- Concurrent edits can introduce cycles. Reject known cycles on write and retain cycle guards on read.
- A changed composite can recalculate earlier scores. Preview the impact and retain the previous stat and membership details for rollback. Do not promise an immutable parent chart.

## Migration Plan

Ship additive schema support before configuring accounts. Test on a fixture with five activities sharing one habit. Reuse matching units and section IDs, verify scores, then replace only the intended composite member with approval. To revert, restore the previous member and weight. No deployment edits personal data.
