# Proposal

## Why

The owner wants one system for eating, health, fitness and money, where things they do whenever they happen move their numbers: a takeaway adds to Takeaway spend and to treat calories, a deposit adds to Savings, a bar of chocolate counts towards "≤ 600 treat kcal a day" (agreed 2026-12-15, `fork/plans/2026-12-15-goals-stats-model.md`, M9 and M10).

Today OpenTodo has tasks (once) and habits (on a schedule), but nothing for things that just happen. A habit with no schedule still shows in habit views, has a streak and nags. There is also no way for one thing you do to move a measure or a goal.

This is the second of five changes in the plan. Measures (the first) gave the numbers. Activities give the things that move them. The `stats` change will add stats as a third kind of target for the same effects.

## What Changes

- **An activity** is something you log whenever it happens, with an amount: Takeaway (1 portion), Chocolate (45 g), Doomscrolling (30 min), Saved (£50).
  - It has a name, an icon, a unit and a usual serving.
  - It has no schedule, streak, strength, reminders or check-ins, and never shows in a habit view.
- **Logging** works in one tap with the usual serving, or with an amount. It works offline and on every device, and every log can be undone.
  - **Habits screen:** a row of activity chips under the title. Tap logs; long press, right-click or the context-menu key asks for an amount.
  - **Command menu:** "Log activity…" takes `name [amount]`, for example `choc 45`.
  - **Assistant, REST and `ot`:** `log_activity`, `POST /api/v1/activities/{id}/log`, and `ot log choc 45`.
- **Effects:** an activity can move other things. Each effect names a target and an amount per unit logged:
  - **A counted measure:** Takeaway adds £14 a portion to Takeaway spend, or Saved adds £1 per £ to Savings. The measure's value, chart and history include these amounts.
  - **A goal's total:** Chocolate counts 5.3 kcal per g towards "≤ 600 treat kcal a day". This is a new source for Average goals: "From activities".
  - Effects on stats come with the `stats` change.
- **An Activities tab** in the Habits space, next to Habits:
  - one row per activity with its usual serving, its effects in one line and today's total; a tap logs;
  - today's and yesterday's totals, each one editable;
  - New activity, and an activity's page with its totals over time, its effects and its history by day.
- **The assistant, REST and `ot`** can list activities, create one with its effects, and log one by id or by name:
  - MCP: `list_activities`, `create_activity`, `log_activity`
  - REST: `/api/v1/activities`
  - `ot`: `ot activities` and `ot log <name> [amount]`
- **An "Activities" guide** in the app, opened with `?` from the Activities tab and the chip row. `habits.md`, `goals.md`, `measures.md`, `mcp.md` and `cli.md` each get one line and a link.

**Out of scope:**
- Stats, and effects on stats (`stats`, `stats-measured`, `stats-composite-trends`).
- Effects from habits, tasks, projects or labels: only activities have effects in this change.
- Effects on read or automatic measures: a takeaway can't be a body weight reading.
- Timestamps per log: a day's amount per device is what is stored, as for amount habits.
- Editing an activity's effects through REST, MCP or `ot`: created there, edited in the app.
- Imports from food or banking apps.

**ROADMAP:** no row; this is a fork-only change (`fork/CHANGES.md`). No new environment variable. The op schema is additive only. Nothing is **BREAKING**.

## Capabilities

### New Capabilities
- `activities`: activities and how they stay out of habit views, logging (tap, amount, chip row, "Log activity…"), effects, the Activities tab and an activity's page, and activities for the assistant, REST and `ot`.

### Modified Capabilities
- `measures`: a counted measure's value includes the amounts its activities' effects add; "days since" counts activity logs.
- `goal-calculation`: an Average goal can take its daily values from activities, through their effects.

## Impact

- **Op schema** (`internal/sync/ops.go`):
  - task gains `habit_activity` (bool, default false)
  - new `effect` entity, personal: `source_kind`, `source_id`, `target_kind`, `target_id`, `amount`, `position`, `created_at`, `deleted_at`
  - regenerated schema, v1 surface and OpenAPI
- **Server:**
  - `internal/habits`: an `IsActivity` predicate used by every habit reader, streaks, reminders and the habit job
  - `internal/measures`: counted values and "days since" include activity logs
  - `internal/httpapi/activities.go`, `internal/agenttools/read_activities.go` and `write_activities.go`, `internal/cli/cmd_activities.go`
- **Web:**
  - `web/src/lib/activities.ts` (predicate, log planning, name parsing, effect amounts) and `activityActions.ts`
  - every habit view selector filters with `isActivity`
  - `measures.ts` and `goalAverage.ts` read activity amounts
  - the Habits space tab switch, the Activities tab, an activity's page, the chip row, and "Log activity…" in `palette/registry.ts`
  - the same on the phone's Habits screen
- **Docs:** a new `docs/activities.md`, a line each in `habits.md`, `goals.md`, `measures.md`, `mcp.md` and `cli.md`, a `fork/CHANGES.md` row and a changelog fragment.
- **No new dependency.**
