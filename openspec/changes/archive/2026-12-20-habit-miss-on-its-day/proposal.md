## Why

A habit day left unticked charges its stat's failed effect on the day after, so a stat's breakdown shows "done" and "failed" for the same habit on one day: today's check-in and yesterday's miss. The owner wants each habit effect on the day it is about.

## What Changes

- A habit's failed effect for an unmarked missed day applies on that day, not the next. A day becomes missed only once it is over, so today is never charged early.
- A day marked failed is unchanged: it applies on that day.
- Web `statLevel.ts` and Go `internal/stats` change together; the shared vectors follow.

## Capabilities

### Modified Capabilities

- `stats`: habit failed effects apply on the missed day.

## Impact

`web/src/lib/statLevel.ts`, `internal/stats/stats.go`, `web/src/lib/statLevel.vectors.json`, `docs/stats.md`. Levels are recomputed from history, so a stat's earlier days shift by a day where a habit was missed, and its current level can move slightly too: a penalty a day earlier has one more day of fading.
