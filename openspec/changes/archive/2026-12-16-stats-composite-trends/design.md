# Design

## Context

After `stats` and `stats-measured`:
- **Effort stats** have per-day parts (each effect's points per day, capped).
- **Measured stats** have per-day levels from readings and holds.
- **Calculation and surfaces:** both kinds are computed in `statLevel.ts` and `internal/stats`, pinned by shared vectors, and shown on the Stats tab, a stat's page, the stat tools, REST and `ot stats`.

This change adds composites, which read other stats' daily levels, and one breakdown that explains any stat's change over a period (plan M6, M8, M10).

## Goals / Non-Goals

**Goals:**
- composite stats;
- the period breakdown for every kind;
- the Over time chart;
- a habit's rate trend.

**Non-goals:**
- goals on stats;
- a Measures section on the Stats tab;
- a period switch on the habit page.

## Decisions

### D1. Members are effects with a weight

A member is an `effect` with:
- `source_kind: "stat"`;
- `source_id` the member;
- `target_kind: "stat"`;
- `target_id` the composite;
- `weight > 0`;
- `amount` 0.

**Why effects.** The plan's data model already puts every link on `effect`, with a `weight` field for "a stat in a composite". So members get the same ops, Undo and sync as every other link, and the effects editor's remove path is reused.

**New field:** `effect.weight` (number, default 0), declared in `ops.go`. `stat.kind` accepts `composite` (a value, not a field).

**Shares** are each member's weight divided by the sum of the live members' weights. They are shown as percentages.

**Cycles:**
- `addStatMember` refuses an edge that would close a cycle: it walks the target's ancestors through member effects.
- The calculation guards too. A stat already being computed counts as having no level, so a cycle made by two offline devices can't loop. It shows as one member having no level.

### D2. Calculation

- **`compositeLevels(statId, …)`:** computes each member's levels (effort, measured or composite, recursively, memoised per call), then each day's weighted mean.
  - Members with no level that day are left out.
  - The mean starts on the first day any member has a level.
- **`breakdown(statId, from, today)`** returns `{ parts: [{source, sourceKind, stat, count, points}], drift }`:
  - **Effort:**
    - The day parts in the period are summed per effect source. A source feeding two effects on the stat is one part, and the counts add.
    - `drift = change − Σ points`.
  - **Measured:**
    - One part, `{source: measure, points: change}`.
    - Drift 0.
  - **Composite:**
    - For each member `m`, take `share_m × breakdown(m)`, scaling parts and drift alike, and merge parts by `(sourceKind, source, stat)`.
    - Then round each part to whole points, and the drift too.
    - `other = round(change) − Σ rounded parts − rounded drift`. It is shown only when not 0.
  - The change of a composite is its level today minus its level at the period's start. With member shares fixed, that equals `Σ share × member change` only when every member has a level on both days and none is capped at 100. A capped member's share therefore counts its capped change. Any remainder from left-out members lands in "other".
- **Vectors:** `statLevel.vectors.json` gains `composite` and `breakdown` sections, run by both suites. They cover:
  - the spec's Health scenario;
  - a member with no level;
  - a nested composite;
  - a cycle that is guarded;
  - an effort breakdown;
  - a composite breakdown that adds up.

### D3. Screens

- **StatForm:** the Kind control gains Composite, shown when creating. A composite has bands 20, 40, 60, 80 and nothing else to ask.
- **StatPage:**
  - The breakdown line is shown under the header as a second meta line, for every kind.
  - A composite shows **Made of**. Each row is the member's mark and title, a weight field (`w-20`), its share in muted text, and Remove. The add row is a Select of the owner's other stats, minus those that would loop, and Add.
- **StatsTab:**
  - Composites come first.
  - An **Over time** chart sits above the rows. It is a multi-line version of `GoalChart` with band stripes (default bounds), one line per ticked stat, and the axis from 0 to max(100, top).
  - Each row has a small tick toggle (a checkbox with the stat's name as its label).
  - The ticks are kept in `localStorage` (`stats-over-time`).
  - An opened row shows its breakdown line under it. Opening is a disclosure on the row's sparkline area. The row's link still opens the page.
- **Habit page:** one fact line using the kept days counted by `keptRate`, divided by weeks of history over the two 4-week windows.

**Interface budget:**
- The chart is content in the tab's single scroller, not chrome. Chrome above the first row stays as it is (header plus tabs).
- No new scroll region and no shortcut.

### D4. Surfaces

- **`list_stats`:** each composite gains `members`.
- **`stat_summary`:** gains `breakdown` (`parts`, `drift`, `other`) and, for composites, `members`.
- **REST:** follows the views. OpenAPI examples and the v1 surface are regenerated, adding fields only.
- **`ot stats <name>`:** prints the breakdown line under the level.
- **CLI schemas:** gain the fields.

### D5. Guide

`docs/stats.md` gains "Composite stats and what changed" with Health. It is about 120 words, keeping the page under 600. If the page would go over, the measured and composite parts move to `docs/stats-kinds.md`, linked from the Stats guide.

## Risks / Trade-offs

- **Recomputing members per composite:** levels are memoised per render and per request. A deep nest is still small (tens of stats).
- **The breakdown is an attribution, not an identity,** because decay is nonlinear. The drift absorbs the difference on effort stats. On composites, "other" absorbs rounding and left-out members. The spec only promises that the parts add up after rounding.

## Migration Plan

None. Stats without `kind: "composite"` and effects without `weight` behave as before.

## Effect on size and memory

No dependency. A few kB of code. Memory is per request.
