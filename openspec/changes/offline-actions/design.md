# Design

## Context

See `proposal.md` for the five reports. Each involves two views of one action: the active dialog and the shell, separate devices, local and stored dates, a push and the browser cache, or a selection and its original rows.

## Goals / Non-Goals

Keep the current op format and Undo history. Fix the existing paths rather than adding a second sync pass on the server or a new UI surface. Do not rewrite historical records to infer which old manual tallies came from activity logs.

## Decisions

### D1. Keep the removal offer in its owning dialog

`StatPage` mounts `StatEffectsEditor` inside “Effects” and inline for measured stats. Pass an explicit dialog removal handler. Keep the latest successful `removeEffect` entry in that dialog and show a normal Undo button in its feedback area until used, replaced or closed. Move focus from the removed control to Undo and back to the restored control where possible. Use the existing `undoBatch` result and conflict handling. Do not post a second global toast. Leave inline holding actions on `showUndoToast`.

Raising a toast above the overlay would still leave it outside the focus trap. Reuse the existing button and dialog, not a new layout or shortcut. Follow “Close or Done” and “Words on screen” in `docs/design-patterns.md`. No extra chrome, task properties, sidebar destinations or scroll areas: stay within the existing limits of two rows, seven properties, six destinations and three scroll regions.

### D2. Separate direct entries from the amount they fill

`logActivityNow` and Go's `write_activities.go` pass the writer's device key into `checkLinkedHabits`. `planAmount` then mixes an automatic fill into that device's manual amount. Instead:

- Keep each activity addition's own entry. Only for the reverse amount check-in, use a reserved `check-in:activity` tally key in both writers. `tallyId` already includes the owning series piece and date. Two offline fills then edit one row under the existing field clocks. Preserve eligibility, permissions, date, exact-total handling and suppression of echo logs.
- Calculate the remaining amount with the existing exact planner. Keep manual rows independent and retain correction support for the `check-in:` prefix. Capping the displayed total would hide real increments and leave incorrect data for other readers. Do not repurpose `TASK_CHECK_IN` or modify task completion planning.
- Group the direct entry with its reverse changes for Undo. Extend the shared-day guard in `activityLinks.ts` and `undo.ts` for direct additions. Check for surviving direct entries on eligible reverse links for the same date, excluding the entries being undone, deleted entries, pre-link history and generated servings. Keep the shared fill and occurrence while supported. Otherwise reverse only the owned changes, respecting newer field clocks and independent progress. Test both winning and losing writers after replay; do not rely on a remote Undo stack.

### D3. Resolve the occurrence before projecting its day

`habitCheckDay` currently infers an earlier date from the advanced series' local time. The offset on that date can differ. Resolve recorded occurrences from their own due time, zone and original date, including the correct lineage piece. For scheduled days without a record, evaluate nearby series dates at the rule's wall time and project each to the viewer's logical date. Do not subtract a fixed 24 hours or reuse the next occurrence's offset. Preserve floating dates, amount tally dates and local instance times.

Use one pure mapping for check state, `habitTodayMark`, `habitDays`, `threadDays` and target counts. Group by viewer day before computing periods with the configured week start. Keep the original key for `uncheckToday` and writes. Include `useViewerZone()` in affected memo inputs, especially `ProjectHabitRow`, board and strip selectors. A change of zone need not change `useToday()`.

Distinguish today's note request in `dayNoteStore` from an explicit history date. Pass a display date and occurrence key to `DayNoteDialog` for today's board and calendar actions. Read and edit that record, not a new record keyed by the title date. Do not infer intent from equality with today.

### D4. Carry urgency independently of content consent

The current “Push payload privacy” allowlist excludes urgency. Amend it only for a boolean on reminder pushes. Read the existing reminder flag in both initial and repeat scans in `internal/push`. Keep `dueReminder` and its hook conversion compatible. Pass urgency to `BuildPayload` independently of `IncludeContent`. Keep title and due opt-in and never include descriptions.

In `push-sw.js` keep the local reminder's urgency when available; otherwise use a strict true flag from the push. A missing flag defaults to ordinary. Preserve stale and duplicate suppression. Do not fetch, wait for sync, mutate the cache or override OS sound policy.

### D5. Apply checklist reopening last

`bulk.ts` calls `planReopenSubtasks` on the original rows inside the completion loop. Instead, collect rolling series with the option enabled. Merge all completion changes, overlay their task patches on a copy of the rows, then plan reopening against that result. Merge the reopening patches last before the single undoable write. This avoids selection sorting, intermediate writes and a second Undo. Reuse the existing exclusions for trash, series records and children with rules. Preserve all-completed selections and terminal occurrences.

## Risks / Trade-offs

- **Old clients still use device tallies** → do not guess at old contributions. Check convergence with upgraded writers, including manual edits and Undo during sync.
- **A time-zone change can leave cached marks stale** → test an already mounted project row with unchanged tasks and date.
- **A push could reveal content** → test both consent modes and an absent local row, including repeat deliveries.

## Migration Plan

Ship the server and bundled web app together. No schema changes, new dependencies or mandatory settings. Existing clients ignore the extra push flag. Older servers omit it. Rollback needs no database conversion: existing tally readers already sum ordinary tally rows, including reserved keys. No material container size or memory increase is expected.
