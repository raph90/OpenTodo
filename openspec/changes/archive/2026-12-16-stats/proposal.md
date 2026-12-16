# Proposal

## Why

The owner wants to answer "how healthily am I eating?" and "how much care am I taking of my relationships?" from what they already do and log (agreed 2026-12-15, `fork/plans/2026-12-15-goals-stats-model.md`, M3, M4, M7, M10, M12). A goal can't answer these. A goal is something to achieve by a date, and then it's done. These are things to maintain: a level now that rises with good choices, falls with bad ones, and fades when nothing happens.

This is the third of five changes in the plan:
- Measures (the first) gave the numbers you record.
- Activities (the second) gave the things you log whenever they happen.
- Stats are the level those actions move.

## What Changes

- **A stat** is something to maintain, such as Nutrition, Focus or Family. Each has a level from 0 to 100.
  - It starts at a baseline (default 50) on the day it is made.
  - What you do moves it up or down.
  - It drifts back towards the baseline when nothing moves it. "How long it lasts" (Days, Weeks or Months) sets how slowly.
  - This change adds **effort** stats only. Measured stats (on a measure, such as Strength on Squat 1RM) and composite stats come in the next two changes.
- **Effects move a stat.** An effect names a source and the points it adds or takes. The sources:
  - **An activity:** points per usual serving. Pizza −3 Nutrition; 45 g of chocolate is 2¼ servings of 20 g.
  - **A habit:**
    - done: points once per done day, scaled by amount for an amount habit;
    - tiny: its own points, or half of done's when it has none;
    - missed: points the day after a due day ends undone.
    - A skipped day never moves anything.
  - **A task:** points once, on the day it is completed.
  - **A label or a project:**
    - done: points for each of its tasks completed that day;
    - overdue: points for each of its tasks overdue that day.
  - **A measure:** points each day its latest reading is over, or under, a threshold. For example, Inbox over 20 is −3 a day.
  - **A daily cap** on any effect stops one busy afternoon from outweighing a steady month. For example, +2 for each #admin task done, at most +8 a day.
- **Bands** name the level: Very bad, Bad, OK, Good or Excellent. The boundaries default to 20, 40, 60 and 80, and the owner can move them.
- **A Stats tab** in the Goals space, next to Goals and Measures, on desktop and phone:
  - one row per stat with its level, band, change over the tab's period (1, 4 or 12 weeks, the Measures period switch) and a sparkline;
  - New stat;
  - **a stat's page:**
    - its level, band and change, and a chart of the level with band stripes;
    - its effects, editable in place;
    - "What moved it": the points each action added or took, by day.
- **An activity's page** can add effects on stats, beside its effects on measures and goals.
- **The assistant, REST and `ot`** can read stats:
  - MCP: `list_stats` and `stat_summary`
  - REST: `GET /api/v1/stats` and `GET /api/v1/stats/{id}`
  - `ot`: `ot stats` and `ot stats <name>`
  - Stats and their effects are created and edited in the app.
- **Two guides** in the app:
  - "Stats", opened with `?` from the Stats tab and a stat's page;
  - "Goals, stats and measures", the model on one page: achieve, maintain, record.
  - `goals.md`, `habits.md`, `activities.md`, `mcp.md` and `cli.md` each get one line and a link.

**Out of scope:**
- Measured stats, with holds, fading and regaining (`stats-measured`).
- Composite stats, the chart of several stats, and the period breakdown through composites (`stats-composite-trends`).
- A goal on a stat's level ("Health to Good").
- Habit numbers (strength, streak) as stat inputs: they need the weighted inputs of a measured stat.
- Creating or editing stats and effects through the assistant, REST or `ot`.
- Notifications when a stat changes band.

**ROADMAP:** no row; this is a fork-only change (`fork/CHANGES.md`). No new environment variable. The op schema is additive only. Nothing is **BREAKING**.

## Capabilities

### New Capabilities
- `stats`: the stat, effort levels and drift, bands, effects on stats from activities, habits, tasks, labels, projects and measures, with daily caps, the Stats tab and a stat's page, and stats for the assistant, REST and `ot`.

### Modified Capabilities
- `activities`: an activity's effects can target a stat, with points per usual serving.

## Impact

- **Op schema** (`internal/sync/ops.go`):
  - new `stat` entity, personal: `title`, `icon`, `color`, `kind`, `baseline`, `lasts`, `bands`, `position`, `created_at`, `deleted_at`
  - `effect` gains `trigger`, `threshold` and `cap`; `source_kind` takes `habit`, `task`, `label`, `project` and `measure` as well as `activity`; `target_kind` takes `stat`
  - regenerated schema, v1 surface and OpenAPI
- **Calculation in one place, twice:** `web/src/lib/statLevel.ts` and `internal/stats`, run against shared `web/src/lib/statLevel.vectors.json`, listed in `docs/contracts.md`.
- **Server:** `internal/httpapi/stats.go`, `internal/agenttools/read_stats.go`, `internal/cli/cmd_stats.go`; `ot mcp --decrypt` opens stat titles.
- **Web:**
  - `web/src/lib/statLevel.ts` and `statActions.ts`
  - the Goals space tab switch gains Stats; `StatsTab`, `StatPage`, `StatForm` and a stat effects editor
  - the activity `EffectsEditor` lists stats
- **Docs:** `docs/stats.md`, `docs/goals-stats-measures.md`, a line each in `goals.md`, `habits.md`, `activities.md`, `mcp.md` and `cli.md`, a `fork/CHANGES.md` row and a changelog fragment.
- **No new dependency.**
