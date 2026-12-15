# Proposal

## Why

A habit day can be done, tiny or skipped, and a day nobody touched reads as missed. There is no way to say "I didn't do it". The owner marked a missed Monday as Skipped to record it, and their habit's "down 100%" disappeared, because a skip is excused: it counts for neither side of the kept rate. Goals meanwhile count a skip as missed, so the same skip means two things. Habits need an explicit Failed, shown as a cross, and Skipped needs one meaning.

## What Changes

- **Failed.** A habit day can be marked Failed from every menu that offers Skip (the board's day menus, the habit page, the calendar, the phone) and through `log_habit` (`state: "failed"`), the REST route and `ot`. Marking today failed moves the habit on, as Skip does; Clear takes it back. A failed record is a skipped record with the new additive field `failed` true, so an older client reads it as a skip, never as done.
- **Counting.** A failed day counts against the habit everywhere: it breaks the streak, lowers strength, counts as due and not kept in trends, and as missed in goals.
- **Skipped is excused everywhere.** A skip no longer counts against a goal (it is left out, as it already is from streaks, strength and trends). This replaces goal-live-progress's rule that skips count as missed.
- **Untouched days** keep today's counting (against the habit) and their faint look.
- **A cross.** A failed day shows a bold × in the month grid, the year, the week board, the cards' week dots and the phone's day strip.

Not **BREAKING**: one additive field, no new environment variable.

Out of scope: a reason or note prompt on failing (the day's note already exists); failing a day of a times-per-week habit counts as a recorded non-kept day only; automatic crosses on untouched days.

Roadmap: advances the **Habits area** (forgiving on a bad day, honest about a missed one); a fork change listed in `fork/CHANGES.md`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `habits`: a new requirement for failed days; skipped days are excused in every count.

The pending changes `goal-live-progress` (goal-calculation) and `habit-goal-trends` (habits), merged but not yet archived, are edited in place so their requirements say skips are excused and failed days count as missed.

## Impact

- Op schema: task `failed` (bool). Regenerated op schema, OpenAPI and v1 surface.
- Web: `web/src/lib/habits.ts`, `habitLog.ts`, `seriesPlan.ts`, `recurring.ts`, `trends.ts`, `goals.ts`, the day menus and the habit marks (Thread, month grid, year, board, phone strip).
- Server: `internal/habits` (marks, stats, PlanLog), `internal/sync` (PlanActOn skip with failed), `internal/agenttools` log_habit, `cmd/ot`.
- Shared vectors `web/src/lib/habits.vectors.json` gain failed days.
