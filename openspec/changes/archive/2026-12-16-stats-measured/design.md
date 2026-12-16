# Design

## Context

The `stats` change added the `stat` entity with effort stats:
- levels in `web/src/lib/statLevel.ts` and `internal/stats`, pinned by `statLevel.vectors.json`;
- the Stats tab, a stat's page, the stat form and the effects editor;
- `list_stats`, `stat_summary`, `GET /api/v1/stats` and `ot stats`.

Measures (the `measures` change) give readings through `measureValueAt` and `readingsOf` on the web and `internal/measures` in Go. Habit numbers are refs (`habit:<id>:<number>[:weeks]`) whose daily series come from `habitNumberSeries`. Goals on a measure carry `metric_start` and `metric_target`.

This change adds measured stats on top of all that (plan M5, M7; Q1 Normal, Q2 holds per stat, Q3 no points).

## Goals / Non-Goals

**Goals:**
- Measured stats: estimate, average and latest.
- Holding actions.
- Measured bands.
- The form, the page and the surfaces for all of these.

**Non-goals:**
- Composite stats and the period breakdown (next change).
- Goals on stats.
- Points on measured stats.

## Decisions

### D1. Data model: additive fields on `stat` and `effect`

The new `stat` fields:

| Field | Kind | Default | Meaning |
|---|---|---|---|
| `measure_id` | nullable string | null | A measure id or a habit-number ref |
| `read` | string | `"estimate"` | `estimate` or `average`. A latest-only source ignores it |
| `fade` | string | `"normal"` | `slow`, `normal` or `fast` (half-life 63, 35 or 14 days) |
| `floor` | nullable number | null | Null means zero |
| `zero` | nullable number | null | Value at level 0 |
| `hundred` | nullable number | null | Value at level 100 |

The new `effect` field is `holds` (bool, default false). A holding effect has `amount` 0 and `holds` true.

All fields are declared once in `internal/sync/ops.go`, and the op schema is regenerated. Nothing is renamed or removed.

The kind is set at creation, so an effort stat never becomes measured. The form doesn't offer the switch, so two devices can't disagree about a stat's kind.

Zero and hundred are copied from the goal when the owner picks it. Storing numbers, not a goal id, is what keeps "raising the goal does not drop the stat" true. It also leaves nothing to follow when the goal is deleted.

### D2. Calculation: `measuredLevels` beside `statLevels`

Both sides add one pure function. The web takes `(stat, readings, holdDays, from, today)` and returns `StatLevel[]`, starting from the first reading. Go has the same in `stats.MeasuredLevels`.

- **readings:** the measure's values by date.
  - A read measure: each day's reading (the last one when a day has several).
  - A counted measure: its running total.
  - An automatic measure: its readings.
  - A habit number: its daily series.
  - The model builds this with the existing helpers. Readings before the stat was made count, because a test before the stat existed still says where you are.
- **holdDays:** the set of days with a holding action, from the effects with `holds`.
  - It reuses the day lists the effort calculation already walks: activity totals, habit done and tiny days (with the finished-series rule), task and record completions, and label or project completions.
  - So holding has one implementation of "which days did this happen".
- **The walk:** day by day from the first reading to today, using the rules in the spec.
  - For an estimate it records, per day, whether the day was a reading, a regaining day (with what was won back) or a fading day.
  - "What moved it" and the page's line ("tested 90 kg, 3 weeks ago") read those records.
- **Bands:** `bandBounds` accepts boundaries up to 100 (no change), and a measured stat is created with 25, 50, 75 and 100. `bandOf` already gives Excellent above the last boundary.

The level has no top. The chart axis is `0..max(100, ceil(max level to 10))`.

Shared vectors: `statLevel.vectors.json` gains a `measured` section, run by both test suites. It covers:
- the spec's scenarios: three weeks off, held, regaining, past the target, lower is better, average, latest and no reading;
- a reading on a holding day;
- an average gap.

### D3. Summary and "What moved it"

`statSummary` gains a `measured` branch:
- level, band and change over the period;
- the estimate E, the tested value T and its date (for an estimate), or the value read;
- `moved`: the reading and regaining days in the period, newest first;
- `drift`: the change in level from fading over the period.

Effort stats are unchanged.

### D4. Screens

- **StatForm:**
  - A segmented Kind control (Effort, Measured), shown only when creating.
  - Measured shows:
    - the measure Select, grouped into measures and habit numbers;
    - Read (Estimate or Average), for read and counted measures;
    - "From goal" (a Select of live goals on the chosen measure, which fills zero, hundred and the floor);
    - zero and hundred in the measure's own format (`parseMeasure`, `formatMeasure`);
    - the floor and Fade (Slow, Normal or Fast), for Estimate.
  - Bands default to 25, 50, 75 and 100 when Measured is chosen.
- **StatPage:**
  - The header's lead line keeps level, band and change.
  - A second meta line holds the estimate sentence.
  - The chart passes `max` for the axis.
  - "Held by" is a smaller editor: a grouped source Select plus Add, with each row removable. The source groups are activities, habits, tasks, labels and projects.
  - "What moved it" is unchanged in form. Its rows come from D3.
- **StatsTab:** a stat with no level shows "No reading" in the level column, and its sparkline is empty.

**Interface budget:**
- The page adds no chrome row. The lead line already exists, and the estimate is one line of meta under it.
- The form is a sheet, with no change to the list's chrome.
- The screen keeps one scroll region.
- No new shortcut.

### D5. Server surfaces

`agenttools/read_stats.go` loads readings for the stat's measure with the existing measure loader, and habit-number series through `internal/measures`. It then calls `stats.MeasuredLevels`.

- **Views:**
  - `kind`, `read`, `unit`, `estimate`, `tested` and `tested_on` (or `value`) are added.
  - `level` and `band` are nullable.
  - `holds` lists the holding effects.
- **REST:** reuses the views. The OpenAPI examples are regenerated, and the v1 surface golden gains fields only.
- **`ot stats`:**
  - The table shows "—" for a stat with no level.
  - `ot stats <name>` prints the estimate line.
  - `schema/stat.json` and `stat_detail.json` gain the fields.

### D6. Guide

`docs/stats.md` gains "Measured stats", about 150 words, keeping the page under 600. It covers Strength (estimate, held by Gym, fade speeds) and Sleep (average).

## Risks / Trade-offs

- **Readings before the stat was made count.** A measured stat therefore shows history at once, which is the point; the change over the period may include days before the stat existed. Acceptable: it describes the measure.
- **Measure with many daily readings over years.** The walk is linear in days since the first reading. This is fine on a phone: 3,650 days is trivial.
- **Habit-number series cost.** Computing them is the existing goal path, so there is no new cost class.

## Migration Plan

None. A stat without `kind: "measured"` behaves exactly as before.

## Effect on size and memory

No dependency. A few kB of code. No runtime memory beyond the per-day walk.
