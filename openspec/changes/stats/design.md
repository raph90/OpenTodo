# Design

## Context

- **The plan:** `fork/plans/2026-12-15-goals-stats-model.md` (M3, M4, M7, M10–M13). This is change 3 of 5. The owner confirmed Q4 on 2026-12-16: the phone gets the same Stats tab.
- **Effects today (activities, change 2):**
  - One `effect` entity: `source_kind` (only `activity`), `source_id`, `target_kind` (`measure` or `goal`), `target_id`, `amount`, `position`, `created_at`, `deleted_at`.
  - `web/src/lib/activities.ts` and `internal/measures/activities.go` turn an activity's daily tallies into amounts per target (`activityAmounts`, `ActivityAmounts`).
  - The activity page edits effects with `EffectsEditor`.
- **Habit days:** `habitDays(series, tasks, from, to, today, opts)` on the web and `habits.DaysWith` in Go give each day's state (done, tiny, partial, skipped, failed, missed, …), the same states the habit's streak reads. On the web each day also carries an amount habit's amount; Go reads amounts with `habits.AmountsOf`.
- **Measures:** `measureValueAt` and `measures.ValueAt` give a measure's value on a day. Counted measures include activity amounts (`activityReadings`, `ActivityReadings`).
- **The Goals space:**
  - A `SegmentedControl` in the header switches Goals and Measures (`GoalsScreen.tsx`).
  - The phone uses the same screen.
  - The Measures tab has a 1/4/12-week period.
- **Op schema kinds:** there is no number-list kind (`internal/sync/kinds.go`).

## Goals / Non-Goals

**Goals:**
- One pure calculation of a stat's daily levels, the same on the web and the server, pinned by shared vectors.
- Effects stay one entity: a stat is one more target, and new sources only add fields.
- The level stays explainable: every point on the chart can be traced to an action or to drift.

**Non-Goals:**
- Storing levels. They are recomputed from the data, so nothing has to be migrated or kept in sync.
- Measured and composite stats. Their fields come with their own changes. `kind` leaves room for them.
- Notifications or streak-like nudges on stats.

## Decisions

### D1. The `stat` entity

**Choice:** a new personal entity, synced like `measure`:

| Field | Kind | Default | Notes |
|---|---|---|---|
| `title` | content | `""` | Encrypted on an encrypted account |
| `icon`, `color` | string | `""` | |
| `kind` | string | `"effort"` | `measured` and `composite` come later |
| `baseline` | number | `50` | 0–100 |
| `lasts` | string | `"weeks"` | `days`, `weeks` or `months` |
| `band_bad`, `band_ok`, `band_good`, `band_excellent` | number | `20`, `40`, `60`, `80` | Where each band starts |
| `position`, `created_at` | number | `0` | |
| `deleted_at` | nullable number | `null` | |

- **Bands as four fields:** with no number-list kind, four numbers are simpler than a new kind.
  - Each boundary converges on its own.
  - The form refuses an order that isn't rising.
  - When synced edits leave them out of order, the calculation falls back to the defaults.
- **Scope:** personal, in the same sync scope as `measure` and `effect`.

**Alternative:** a goal kind (the superseded `activity-scores` spec). **Why not:** see plan M3. A goal finishes; a stat fades.

### D2. Effects gain sources, triggers and a cap; `amount` is the points

**Choice:** `effect` gains three fields:
- `trigger` (string, default `""`): `done`, `tiny`, `missed`, `overdue`, `over` or `under`;
- `threshold` (number, default `0`), read by `over` and `under`;
- `cap` (nullable number, default `null`): the most the effect moves its target in a day, in either direction.

`source_kind` takes `habit`, `task`, `label`, `project` and `measure` besides `activity`, and `target_kind` takes `stat`.

On a stat, the effect's `amount` is its points:
- per usual serving for an activity;
- per occurrence for the others.

**Alternative:** a separate `points` field (plan M3). **Why not:**
- Each effect has exactly one number, and its meaning follows from its target.
- A second field would always leave one of the two empty.
- The activity editor already writes `amount`.

**Validation:**
- The server keeps validating kinds only.
- The editors offer only valid source, trigger and target combinations.
- The calculation ignores an effect whose combination isn't one of the spec's rows. This also covers one written by a newer client.

### D3. One calculation in two parts: daily points, then levels

`web/src/lib/statLevel.ts` and `internal/stats` (Go twin):

1. **`statPoints(stat, effects, data, from, today)`** gives, for each day, the points of each effect after its cap: `Map<date, Array<{effectId, points, count}>>`.
   - **Activity:** daily totals from `dayTotals`, × amount ÷ `servingOf`.
   - **Habit:** `habitDays` over the range, read with the logical-day rules:
     - `done`: amount points, × the day's amount ÷ `habit_amount` for an amount habit;
     - `tiny`: amount points, or half of done's effect when the stat has no tiny effect for that habit;
     - `missed`: a `missed` or `failed` day puts the points on the next day;
     - skipped and blank days give nothing.
   - **Task:** the logical day of `completed_at`. A recurring task counts each completion record.
   - **Label or project:**
     - `done`: count the tasks completed on each day;
     - `overdue`: for each open or later-completed task with a due date D and completion day C, add 1 to each day from D+1 to the day before C (or today). This runs over a difference array, so the cost is linear in tasks plus days.
     - A project's tasks include those of its sub-projects.
     - Tasks in the Trash and deleted tasks are left out.
   - **Measure:** the measure's value at the end of each day (the readings the measure's page uses, including activity amounts), compared with the threshold.
   - **Cap:** applied to each effect's day total.
2. **`statLevels(stat, pointsByDay, today)`** walks from the stat's creation day to today:
   - `fast *= 0.5^(1/5)` and `slow *= 0.5^(1/H)`, with H = 14, 42 or 120;
   - then each half of the day's points goes to each part;
   - when baseline + fast + slow leaves 0–100, both parts scale by the same factor to land on the bound;
   - it returns `[{date, level}]`.
3. **`statSummary(levels, points, weeks)`** gives the level, band, change over the period, "what moved it" by day, and drift.
   - Drift = the change over the period − the sum of the period's points.

**Days:** logical days throughout. On the web: the device's zone and day start. On the server: the owner's zone and day start, as the measures job and habit tools use.

**Vectors:** `web/src/lib/statLevel.vectors.json`, listed in `docs/contracts.md`, run by `statLevel.test.ts` and `internal/stats/stats_test.go`. Two sections:
- **levels from daily points:** drift by lasts, the clamp, bands and moved bands;
- **points from data:** activity servings, habit done/tiny/missed/skipped/amount, a task, label done and overdue with a cap, a measure threshold, a trashed source.

The spec's scenarios are cases in them.

**Cost:** a stat made two years ago with ten effects is about 730 days × 10 effects. The web model memoises per stat on its inputs. The server computes on demand per call.

### D4. The web model and screens

- **`useStatsModel(today)`** reads the following through the existing local-data hooks and memoises one summary per stat:
  - stats and effects;
  - tasks, tallies and habit options;
  - measures, goals and entries.
- **`GoalsScreen`:**
  - the tab type becomes `'goals' | 'measures' | 'stats'`, remembered as before;
  - routes `{view: 'goals', tab: 'stats'}` and `{view: 'goals', tab: 'stats', stat: id}`;
  - the period switch moves from Measures to the space, and Measures and Stats share it.
- **`StatsTab`:** rows like `MeasuresTab`: icon, title, level, band, change, sparkline, chevron. New stat in the header actions; on phones it is an IconButton, as on Activities.
- **`StatPage`:**
  - `PageHeader` with Edit and Delete in the overflow, and `help="stats"`;
  - facts: level, band, change;
  - the chart;
  - the "Effects" section with `StatEffectsEditor`;
  - the "What moved it" section.
  - One scroller.
- **Chart:** `measureChart` builds the points. `GoalChart` gains optional band stripes: four boundaries drawn as faint horizontal bands with tokens, no labels.
- **`StatEffectsEditor`:**
  - each row reads "Pizza · −3 a serving" or "#admin · overdue · −1 a task, cap −5";
  - Add opens one picker of sources: activities, habits, projects, labels, measures and tasks (search). It reuses the goal link picker's sources;
  - then the trigger (only where the source has one), the points, the threshold for a measure and an optional cap.
- **Activity `EffectsEditor`:** its target picker lists stats with "points a serving".
- **`StatForm`:** title, icon, colour, baseline, how long it lasts, and the four band boundaries under a "Bands" field.
- **Interface budget:**
  - the switch has three segments in the existing header row, so chrome stays at two rows;
  - one scroller on each screen;
  - no new sidebar destination and no shortcut.
  - The phone gets the same screens through the shared `GoalsScreen`.

### D5. Server surfaces

- **`internal/agenttools/read_stats.go`:**
  - `list_stats` `{weeks}` returns `stats: [{id, untrusted_text: {title}, kind, level, band, change, sparkline}]` with `today`, `timezone` and `server_time`;
  - `stat_summary` `{id | name, weeks}` adds `effects` (source title as untrusted text, trigger, points, cap), `moved` (by day) and `drift`;
  - a name on an encrypted account is refused: "use the id".
  - Both are reads, added to the assistant disclosure list and kept out of the in-app assistant until it names stats.
- **REST `internal/httpapi/stats.go`:**
  - `GET /api/v1/stats` and `GET /api/v1/stats/{id}` with `routes.handle(..., authed)`;
  - `weeks` is validated, unknown ids answer 404;
  - OpenAPI examples are recorded, and `docs/api.md` gets rows.
- **`ot`:**
  - `ot stats` is a table with level, band and change;
  - `ot stats <name|id>` shows the summary;
  - with schemas and goldens as for activities.
- **`ot mcp --decrypt`** opens stat titles and effect source titles in the two tools' answers.

### D6. Guides

- **`docs/stats.md`:**
  - `screens: [stats]`, under 600 words;
  - Nutrition and Organisation worked end to end;
  - one image at 1280 in light and dark.
- **`docs/goals-stats-measures.md`:**
  - `screens: [goals]`;
  - a "you want → use" table and one example each.
- One line each in `goals.md`, `habits.md`, `activities.md`, `mcp.md` and `cli.md`.

## Risks / Trade-offs

- [Overdue history reads the current due date: rescheduling a late task forward erases its past overdue days] → Accepted and stated in the spec. Storing daily snapshots would need a job and storage, against "computed, not stored". The cap limits the swing.
- [Editing an effect rewrites the past] → Intended: the level is always "as if these rules had always applied". The stat page shows effects next to the chart, so the reason is visible.
- [Long histories cost CPU on each render or call] → Memoised per stat on the web. The server works per request over one stat's inputs. A two-year test in each language keeps the cost tested and linear.
- [Web and server disagree on a day boundary] → Both use the owner's zone and day start. Vectors pin logical-day cases for task completion times near the day start.
- [A newer client writes an unknown trigger] → The calculation ignores effects it doesn't understand, so an old client shows a level without them instead of failing.

## Migration Plan

- Additive op schema: regenerate the op schema fixture, v1 surface and OpenAPI.
- No data migration: stats start at their baseline on the day they are made.
- **Rollback:** remove the tab and the routes. Stat and effect rows stay in the op log, unread.
