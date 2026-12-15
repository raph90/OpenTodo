# Design

## Context

A habit day's record is a task with `series_id`, `completed_at` and the flags `skipped` and `tiny` (habits D1, habits-home D5). `web/src/lib/habits.ts` turns records into marks (`recordsByDate`) and day states (`dayState`), and measures streak and strength (`habitStats`). `internal/habits` does the same on the server, and both are held to `web/src/lib/habits.vectors.json`. Trends (`trends.ts` `keptRate`) leave skips out; goals (`goals.ts` `scoreHabitForGoal`) count them as missed (goal-live-progress D2).

## Goals / Non-Goals

**Goals:** one way to say "I didn't do it" that counts against the habit everywhere; Skip excused everywhere; a cross that reads apart from a skip and a missed day.

**Non-Goals:** automatic crosses on untouched days, a reason prompt, changing how untouched days count.

## Decisions

### D1. A failed record is a skipped record with `failed` true
A new task field `failed` (bool, default false). A failed day writes `completed_at`, `skipped: true`, `failed: true`. Every check that reads `skipped` as "not done" (Completed, filters, the end condition, statistics, the logbook) stays right with no change, and an older client reads a failed day as skipped, never as done. Writing done, tiny or skipped on the day sets `failed: false`. Alternative: `failed` alone with `skipped` false; an older client would then read the day as done.

### D2. A mark of its own
`RecordMark` and `DayState` gain `failed`. `recordsByDate` reads `skipped && failed` as failed. A failed mark is a record of the day (`marks`: Today and the calendar treat the day as settled, the series moves on), but not kept: the streak loops break on it, strength counts it 0, the last seven count it not kept, `atRisk` and "back on track" read it as missed. On an amount habit a failed mark wins over the day's tallies, as done, tiny and skipped do.

### D3. Skips excused in goals
`scoreHabitForGoal` leaves a skipped day out, and counts a failed day as missed. The away-period special case goes: a skip is always excused. Trends count a failed day as due and not kept.

### D4. Writing it
`OccurrenceAction` skip gains `failed?: boolean`; `statePatch` writes `failed` with every complete and skip. `planPastDay` and `planLog` accept `failed` as a `DayChoice`. On the server `LogFailed = "failed"` in `internal/habits`, and `opsync.OccurrenceAction` carries `Failed`; `log_habit`, `POST /api/v1/habits/{id}/log` and `ot habits log` accept `failed`.

### D5. Menus and the cross
Every menu with Skip gets **Failed** right after it (icon `x`): `DayMenu` (the board's today and past-day menus, the habit page's), the calendar's occurrence menu for habits and the phone's day sheets. The habit day cells (`Thread`, the month grid, the year, the board, the phone strip) draw a failed day as a bold × in the danger tone on the cell's empty background; a skipped day keeps its mark, a missed day its faint look. Interface budget: no new rows, scrollers, chrome or sidebar entries; one menu item per menu.

## Data model impact

task `failed` (bool, false), additive. Regenerate the op schema, the v1 surface and OpenAPI. No dependency; no change to image size or memory.

## Risks / Trade-offs

- An older client that edits a failed day writes `skipped` without `failed`; the day stays failed until a newer client changes it, since LWW is per field. Acceptable.
- Goals that relied on skips counting against them change their numbers. That is the owner's decision (excused everywhere).
