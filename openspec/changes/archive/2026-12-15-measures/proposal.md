# Proposal

## Why

The owner wants to track goals and stats from the same numbers: a squat 1RM read by both a Squat 90 kg goal and a Strength stat, savings read by a Save £10k goal, and their inbox and overdue counts read by an Organisation stat (agreed 2026-12-15, `fork/plans/2026-12-15-goals-stats-model.md`).

Today a goal's numbers can't be shared. Each goal owns its own entries, so nothing else can read them, and numbers OpenTodo already knows (inbox size, overdue tasks, a habit's streak) can't be tracked at all. Measures are the first of five changes in the plan. The stats changes build on them.

## What Changes

- **A measure** is a number you track, with a title, unit, icon and direction (higher or lower is better). There are three kinds:
  - **Read:** you record readings, such as Body weight or Squat 1RM. Its value is the latest reading.
  - **Counted:** its value is a running sum, such as Savings or km run. You add amounts, and you can set the value outright.
  - **Automatic:** OpenTodo records a reading every day from your tasks. Sources: inbox count; overdue, open or done-in-7-days tasks in a scope; the share of tasks done in a scope; minutes tracked in a scope; or days since an activity or habit was last logged. A scope is everything, a project, a label or a saved view.
- **Habit numbers** can be read like measures and are never stored: a habit's streak, strength, kept rate and amount over a period, and a measured habit's value. They appear under each habit wherever a measure can be picked, and have full history.
- **Goals read measures.**
  - A goal measured by a number reads a measure, or a habit number.
  - Each existing goal with its own entries gets a measure made from them, with the same id derived from the goal, on any device. Nothing changes on screen.
  - Recording a value on the goal's page records a reading of its measure.
- **A Measures tab** in the Goals space lists each measure with its value and its change over 1, 4 or 12 weeks. A measure's page has its chart, its history, recording or adding a value, and its settings.
- **The assistant, REST and `ot`** can list measures, read one with its history, record a reading and create one:
  - MCP: `list_measures`, `get_measure`, `record_measure`, `create_measure`
  - REST: `/api/v1/measures`
  - `ot`: `ot measures` and `ot measure <name> <value>`
- **A "Measures" guide** in the app, opened with `?` from the Measures tab and a measure's page. `goals.md`, `mcp.md` and `cli.md` each get one line and a link.

**Out of scope:**
- Stats, activities and effects (the next changes in the plan).
- Imports from health apps or banks.
- Back-filling automatic measures for days before they were made.
- Sharing measures: they are personal, like goals.

**ROADMAP:** no row; this is a fork-only change (`fork/CHANGES.md`). No new environment variable. The op schema is additive only. Nothing is **BREAKING**.

## Capabilities

### New Capabilities
- `measures`: measures and their kinds, readings, automatic readings, habit numbers, the Measures tab and a measure's page, and measures for the assistant, REST and `ot`.

### Modified Capabilities
- `goal-calculation`: a goal measured by a number reads it from a measure or a habit number, and every existing goal's entries become its measure's readings with the same results.

## Impact

- **Op schema** (`internal/sync/ops.go`):
  - new `measure` entity, personal, with an id unique on the server
  - `goal_metric_entry` gains `measure_id` and `mode` ("" a reading or an amount, "set" sets a counted value)
  - `goal` gains `metric_measure_id`
  - regenerated schema, v1 surface and OpenAPI
- **Server:**
  - a new `internal/measures` package: automatic sources, habit numbers and the daily recording job (a `jobs.Job`, `jobs.Measures`)
  - `internal/httpapi/measures.go`
  - `internal/agenttools/read_measures.go` and `write_measures.go`
  - `internal/cli/cmd_measures.go`
- **Web:**
  - `web/src/lib/measures.ts` and `measureActions.ts`
  - `goals.ts`, `goalAverage.ts` and `goalChart.ts` read readings through a measure
  - `GoalForm` picks a measure
  - a Measures tab and a measure's page in `web/src/app/goals/`
- **Docs:** a new `docs/measures.md`, a line each in `goals.md`, `mcp.md` and `cli.md`, a `fork/CHANGES.md` row and a changelog fragment.
- **No new dependency.** The Go packages it reuses already exist: `internal/filter` for views, `internal/timetrack`, and `internal/habits` for habit numbers.
