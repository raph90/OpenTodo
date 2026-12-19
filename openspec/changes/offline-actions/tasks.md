# Tasks

Run checks with `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`. Run Vitest commands from `web/`. For each group, watch the new regression fail before changing the implementation.

## 1. Effect removal

- [x] 1.1 Extend `stats.test.tsx` to remove an effect, advance past toast expiry and undo by keyboard and touch inside the open dialog. Check that a measured stat still uses global Undo.
- [x] 1.2 Route the removal offer through `StatPage` and `StatEffectsEditor` per D1. Verify focus, a single restoration and retention of other edits with `npx vitest run stats.test.tsx`. Check the Stats guide against both flows.
- [ ] 1.3 With browser approval, compare “Effects” before and after at 390 and 1280 px in both themes using `make preview` and `make shots`. Verify keyboard access without closing the editor and run `make ui-lint`.

## 2. Direct activity additions

- [ ] 2.1 Reproduce two independent offline calls to `logActivity` in `activityLinks.test.ts`. Merge in both orders and replay. Assert two entries, one fill above partial manual progress, no echo and no loss of later manual increments. Cover Undo from either writer and a sole log.
- [ ] 2.2 Apply D2 to the web and Go direct writers. Add Go cases for the same day and distinct days. Verify with `go test ./internal/agenttools ./internal/habits` and `npx vitest run activityLinks.test.ts`. Leave task-generated check-ins and exact activity totals unchanged.
- [ ] 2.3 Guard shared progress during Undo and verify that surviving logs retain the completion. Rerun `npx vitest run activityLinks.test.ts` including existing task cases. Check the Activities guide explains that both logs survive.

## 3. Habit dates

- [ ] 3.1 Add New York cases to `habitActions.test.ts` and `habits.test.ts` for 7–9 March and 18 October 2026, month end and a custom day start. Check original identity after rollover and uncheck, weekly and monthly counts, and unchanged floating and amount dates.
- [ ] 3.2 Share the occurrence mapping in D3 across date resolution, marks and target calculations. Verify `npx vitest run habitActions.test.ts habits.test.ts` and check the Habits guide against the logical day rules.
- [ ] 3.3 Test the board, Today strip and mounted project row before changing their selectors. Switch New York to UTC on 14 October without changing tasks or today's date. Verify each mark and progress count agrees with its control using `npx vitest run projectHabitRows.test.tsx habitBoard.test.tsx habits.test.tsx`.
- [ ] 3.4 Add today's note and explicit history cases to `habitNotes.test.tsx`. Separate those requests and verify `npx vitest run habitNotes.test.tsx` shows 14 October locally, edits the 15 October 01:00 UTC record once and leaves the explicit date intact.

## 4. Web Push

- [ ] 4.1 Add scheduler and payload tests for urgent and ordinary initial and repeat pushes with content off and on. Carry urgency per D4. Verify `go test ./internal/push` and confirm that default pushes omit title, due and description.
- [ ] 4.2 Test a missing reminder with sound off in `pushWorker.test.ts` before adding the fallback to `push-sw.js`. Verify `npx vitest run pushWorker.test.ts reminderSound.test.tsx` covers urgent, ordinary and older payloads. Check `docs/default-reminders.md` and the push privacy documentation match the payload.

## 5. Checklist selection

- [ ] 5.1 Extend `recurringChecklist.test.ts` through `applyBulk` for both selection orders. Assert the open child, completed sibling and parent date before and after a single Undo. Include disabled reopening, final occurrence, trash and independent recurrence.
- [ ] 5.2 Plan reopening against merged completion results per D5. Verify `npx vitest run recurringChecklist.test.ts bulk.test.ts` and check the checklist guide describes the same result for a selection.

## 6. Integration checks

- [ ] 6.1 Check README and related guides for contradictions. Add `changelog.d/Fixed/offline-actions.md` and record fork differences in the middle of `fork/CHANGES.md`. Run `make docs` and `make docs-check`.
- [ ] 6.2 Run ESLint on changed web files, `npm test` and `npm run build` in `web/`. Run `make bundle-budget` for changed imports. If strings change, regenerate only the English message list and run `make i18n-check`.
- [ ] 6.3 Run `make web` before `go test ./...`. Run `openspec validate offline-actions --strict` and `make check` before marking the last task done. Refresh `make docs` after ticking tasks.
