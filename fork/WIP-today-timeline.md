# Handoff: Today as one day (branch `fork/today-timeline`)

Delete this file in the change's final commit.

## Decisions agreed with the owner (2026-12-07)

1. **Habits:** a habit with a time or a part of the day of its own becomes a row in Today's list at that place, with its check-in mark. Habits with neither stay as cards in the strip.
2. **Events:** timed calendar events become read-only rows at their start, with the calendar's colour and no checkbox, opening the usual details popover. All-day events stay as chips above the list.
3. **Up next** picks the next timed task, habit (not yet kept) or event whose time hasn't passed, and falls back to the first untimed task. It shows on the phone glance and, new, on desktop as a line under Today's title.
4. **Only when the layout follows the clock:** grouped by Time of day and ordered by Due date ascending (`followsClock`). Any other grouping or order keeps the strip and agenda as they are now.
5. Priorities: clean code and separation of concerns. Fork-only for now (upstream specs `today-agenda`, `habits-home` D3, `today-habits-cards` disagree); add a row to `fork/CHANGES.md`.

## Design

- `listGroups` still lays out **tasks only**, so selection, drags, manual order and counts never meet a non-task row. `todayDayGroup()` (new, exported) builds Today's day groups; `todayGroups` uses it, and so does the timeline when it has to create a group.
- `web/src/lib/dayTimeline.ts` is pure, with 11 tests in `dayTimeline.test.ts`:
  - `habitEntries` and `eventEntries` build `DayEntry` values;
  - `entryPart` picks a group as Today does for a task (day parts on: own part, else part of the time; off: an evening habit goes to This Evening, everything else to Today);
  - `placeDayEntries(groups, entries, { today, parts, timeOf })` sets `ListGroup.entries: PlacedEntry[]`. Each entry is anchored `before` a top-level task id, or `null` for the group's end. Missing part groups are created in Today's group order;
  - `upNext(open, entries, today, now)`.
- `web/src/app/today/useTodayTimeline.ts` collects the inputs (the strip's habits via `stripHabits`, the agenda's timed events, slot starts for `timeOf`). It returns `{ groups, entries, inList, cal }`. `cal` has `timed: []` while events are in the list.
- `useListScreen` runs it between `useUpcomingList` and `useListMotion`. It returns `dayEntries` and `habitsInList`, and `agenda` carries the adjusted `cal`.

## Still to do

1. **Render the entries.** In `app/task-list/ListGroups.tsx` `HeadedGroup`:
   - insert entry nodes into `renderListRows(g.rows, renderRow)` before the node whose key is `before` (append when `null`);
   - pass a `renderEntry` prop through `GroupedListProps`, as `eventsFor` is passed;
   - a group with only entries must still render: the early `return null` checks `g.rows.length`.
   New `app/today/DayEntryRow.tsx` holds:
   - `EventEntryRow`: an `<li>` that reuses `AgendaEvent` from `calendar/TodayAgenda.tsx`, with its `shape()` exported;
   - `HabitEntryRow`: an `<li>` with a `DayMark` and `checkInWithUndo`/`uncheckWithUndo`, as `HabitCard` in `habits/TodayStrip.tsx` does; the title opens the habit.
2. **Strip:** `TodayStrip` takes an `omit` set (`habitsInList`) and leaves those habits out (`TaskListView.tsx` line ~120).
3. **Up next:**
   - `glanceOf` in `phone/components/TodayGlance.tsx` takes `entries`, and `next` becomes `UpNext`;
   - show the card when `next.kind !== 'task' || open > 1`;
   - a shared `app/today/UpNext.tsx` with an action wrapper (task → `openTaskFromList`, habit → `navigate({ view: 'habits', id })`, event → `AgendaEvent`) and a desktop `UpNextLine` under the header in `TaskListView` (not on phone);
   - `PhoneList` passes `s.dayEntries`.
4. **OpenSpec change** `openspec/changes/today-timeline/`: the decisions above as D1–D5, as an ADDED capability `today-timeline`. Validate with `OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@1.13.2 validate today-timeline --strict`.
5. **Docs:** update `docs/calendar-events-in-today.md`, `docs/habits.md` and `docs/day-parts.md` (each under 600 words, `make docs-check`). Add `changelog.d/Added/today-timeline.md` and a row in `fork/CHANGES.md`.
6. **Tests:** rendering (an entry between rows, a habit check-in from the list, the strip without it, the agenda without timed events while in the list, everything as before under another grouping), the glance's Up next kinds, and the existing Today, strip and agenda tests (`todayAgenda.test.tsx`, habit strip tests, `phoneListParts.test.tsx`).
7. **Before the PR:** follow `fork/AGENTS.md`. Take phone and desktop screenshots, then open a PR to the fork's `main`; merge only once the `test` check passes.

## Working notes

- Worktree used: `/private/tmp/claude-501/…/scratchpad/wt-fork`. It's temporary; start again from `git fetch origin && git switch fork/today-timeline`.
- macOS: run tests with `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`. Shell-rendering tests need the local-only `PullToSync` workaround (see `fork/AGENTS.md`).
