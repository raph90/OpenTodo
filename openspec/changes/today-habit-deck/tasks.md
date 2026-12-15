# Tasks

## 1. Placing: the planner

- [x] 1.1 `planPlace(seriesId, to)` in `habitInstanceActions.ts` (D3). It covers four cases:
  - The next unmoved pending instance of a habit with instances.
  - The due time of a one-time habit.
  - The `time: ""` record of an untimed habit.
  - `null` when nothing is left, the day is kept or skipped, or the person is a viewer.

  Verify with unit tests in `web/src/lib/habitPlace.test.ts` for each case, plus Undo restoring the move, and run `npm test`.
- [x] 1.2 Today's rows, the calendar projections and `dayInstances` read an untimed habit's `time: ""` record as today's time, with no reminder, and tomorrow is untimed again. Verify with tests in `habitPlace.test.ts` and `dayTimeline` tests.
- [x] 1.3 The "to place" count (D4). Verify with unit tests: 3 → 2 → 1 → 0 for a three-time habit; 1 → 0 for a one-time habit; 0 once kept or skipped.
- [x] 1.4 **Every day at…** (D6): it rewrites `habit_times` or the due time through the habit form's save path, clears the instance's `moved_to`, and gets its own Undo. Verify with a unit test that tomorrow's instances use the new time and Undo restores the old one.

## 2. The deck on a phone

- [ ] 2.1 `HabitDeck` in `web/src/app/habits/`, rendered by `TodayStrip` below 30 rem in place of the stacked row:
  - the top card, two peeking cards, and "N left" / "All done" in the Habits link row;
  - due habits first, then kept ones;
  - the swipe order kept in memory per logical day.

  Verify with `habitDeck.test.tsx` (order, count, a kept habit moving back) and a story at 375 px.
- [ ] 2.2 Swipe (D2):
  - a direction lock at 8 px with `pan-y`;
  - past 35% of the card's width, or a flick, sends the card to the back; less settles it;
  - no write;
  - reduced motion skips the animation.

  Verify with pointer-event tests in `habitDeck.test.tsx`, and check that nothing reaches `mutate()`.
- [ ] 2.3 The ring and the open button behave exactly as on a card. Previous and Next work for assistive technology, and Left and Right work on the focused deck through the shortcut registry. Verify with tests that the ring checks in with Undo, the title opens the habit page, and Next reads the next name and the count; then run `make ui-lint`.

## 3. Lifting and dropping a card

- [ ] 3.1 Lift a card (the deck's top card, or a row card on a wide list) with a still hold or a mouse drag via `beginDrag`. There is no lift when the count is 0 or for a viewer. Verify with tests that a hold lifts, a count of 0 doesn't, and a viewer doesn't.
- [ ] 3.2 Dropping on today's calendar slot or a Today timeline time places it at that time. Dropping on another day or outside settles back. Verify with `todayHabitPlace.test.tsx`: a calendar drop gives 09:30, and another day writes nothing.
- [ ] 3.3 Dropping on a part heading, or on the list while parts are off, opens the `When?` sheet (`TimeField`) at 09:00, 13:00 or 18:00. Done places it; dismiss places nothing. Verify with tests for the Afternoon heading → 13:00 → 16:30, and for dismiss.
- [ ] 3.4 The confirmation toast names the moved instance and offers Undo and **Every day at HH:MM**. Verify with a test that both actions work and the toast text is right.

## 4. Skipped / Failed on the Habits screen

- [x] 4.1 `useDoneSplit` splits `done` (kept or tiny) from `settled` (skipped or failed), and a titled `SettledGroup` with its own session fold replaces `DoneToday` on `HabitsScreen`, `HabitBoard` and `PhoneHabits` (D7). Verify with tests in `habitsScreen.test.tsx` and `phoneHabits.test.tsx`: skipped → Skipped / Failed, failed → Skipped / Failed with a cross, kept → Done today, marked while open → stays, no skips → no group.

## 5. Docs, screens and checks

- [ ] 5.1 Update `docs/habits.md` (or `docs/habit-days.md`): the deck and placing from a card, within the 600-word page limit. Verify with `make docs` and `make docs-check`.
- [ ] 5.2 Add the changelog fragment `changelog.d/Added/today-habit-deck.md`, a `fork/CHANGES.md` row, and English strings via `node scripts/i18n/extract.mjs --write`. Verify with `node --test scripts/repo-checks.test.mjs`.
- [ ] 5.3 Shots of Today and the Habits screen at 390 and 1280 px, light and dark, with the deck, a lifted card, the `When?` sheet and the Skipped / Failed group; then an independent `ui-reviewer` pass and its findings fixed. Deliverable: the shots attached to the PR.
- [ ] 5.4 Run `npm test` and `npm run build` in `web/`, `go test ./...`, `make check`, and `npx --yes @fission-ai/openspec@1.13.2 validate --all --strict`. All must pass before the last box is ticked.
