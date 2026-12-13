# Design

## Context

See proposal.md (Why). Current state:

- **Scoring** is `scoreMetricForGoal` in `web/src/lib/goals.ts`: `total`/`average`/`daily_rating` share one branch (running sum or running mean scored `(v − start) / (target − start)`); `running_average` buckets entries by Monday-based week and scores weeks kept ÷ weeks; `evaluateGoal` combines metric, links and sub-goals with weights, and a child's score is its progress over its success percentage.
- **Daily rating** is a projection: `web/src/lib/goalRatings.ts` builds synthetic `rating:` entries from manual entries, the baseline and `habit_points` links; `HabitRatings.tsx` edits the points; `GoalForm` hides links and sub-goal contribution for it.
- **Charting** is `web/src/lib/goalChart.ts`, with `average` / `daily` / `running_average` cases; `goalHistory.ts` produces dated points for ongoing parents.
- **Habits** expose day state through `web/src/lib/habits.ts` (`dayStateOf`, schedule helpers), amounts through `amountsOf` over tallies, and, after `habit-measure`, a day's number as `habit_value` on its occurrence record.
- **Fields already on goal**: `metric_kind`, `metric_start`, `metric_target`, `metric_unit`, `metric_direction`, `metric_window_weeks`, `success_percent`. Only the web app calculates goals; the server stores fields and the Goals API passes them through.

## Goals / Non-Goals

**Goals:**
- One averaging code path, pure and unit-tested with the three reference goals.
- No data migration: older goals read through a normaliser.

**Non-Goals:**
- Changing Total, Reach a target or Latest value.
- Server-side goal calculation.

## Decisions

### D1. Fields: five additive, four reused

| Field | Kind | Values | Default |
|---|---|---|---|
| `metric_source` | `kString` | `""` (by hand), `"habit"` | `""` |
| `metric_habit_id` | `kNullableString` | habit series id | `null` |
| `metric_group` | `kString` | `""`, `"day"`, `"week"` | `""` |
| `metric_combine` | `kString` | `""`, `"sum"`, `"mean"` | `""` |
| `metric_fill` | `kNullableNumber` | number, or null for skip | `null` |

Reused: `metric_window_weeks` (0 = since start), `metric_target`, `metric_direction` (`above`/`below`), `metric_start` (score floor). `metric_kind` stays `"average"`. Empty `metric_group` marks a goal not yet saved with the new form (D4). None is content: the habit id and numbers are structure; `metric_unit` stays the only content field among them. The Goals API validates enum values and refuses a `metric_habit_id` that is not one of the person's habit series with 400 `invalid_input`.

- **Alternative: a new `metric_kind` value (`"rolling"`).** Rejected: `"average"` already means averaging, and a second kind would leave old Average goals behaving differently from new ones forever.
- **Alternative: one JSON settings field.** Rejected: field-level last-writer-wins on separate fields lets two devices edit different settings without losing either, and every other goal setting is a plain field.

**Data model impact:** five additive fields on `goal`; nothing renamed. No Dexie version (no index). `goal_link` rows with `target_kind: "habit_points"` stay in the log and are ignored.

### D2. One normaliser, one bucket calculation

`averageSettings(goal)` returns `{source, habitId, group, combine, fill, windowWeeks, target, direction, start}` for any goal whose kind is `average`, `running_average` or `daily_rating`, applying the conversion table when `metric_group` is empty. Everything downstream (scoring, chart, form defaults, page labels) reads settings, never `metric_kind`.

`averageOf(settings, values: Map<date, number[]>, schedule, window)`:
1. Window: `[max(goal start | first value, windowStart), min(target date, lastFinished)]`, where `lastFinished` is yesterday (day) or the end of last week (week), extended to today only for daily grouping when today has a value. Week bounds use the person's week start (`periodStart`).
2. Buckets: each day (skipping days `schedule` says the habit does not repeat) or week in the window; `sum` or `mean` of its values; empty → `fill` or omitted.
3. Value: mean of the buckets; score: `clamp01((value − start) / (target − start))`; achieving per direction.

`values` comes from `entryValues(goal, entries)` for a hand-entered source or `habitValues(series, rows, tallies)` for a habit source (record `habit_value` for a measured habit, `amountsOf` for an amount habit). `scoreMetricForGoal`'s `average`, `running_average` and `daily_rating` branches are replaced by a call to `averageOf`; `goalRatings.ts` and `HabitRatings.tsx` are deleted, and `useGoalsModel` stops projecting rating entries.

- **Alternative: keep the per-week hit rate as a scoring option.** Rejected in the design discussion: one score (distance from start to target) is what a parent goal and the progress number need; the weekly dots show which weeks fell short.

### D3. Window on goals measured by linked items

`evaluateGoal` for a goal without a metric and with `metric_window_weeks > 0` narrows the Whole period to the last N finished weeks within the goal's dates before scoring habits and sub-goals; projects and labels ignore windows already. Calendar periods are unchanged. The form shows Window beside Success target for such goals.

### D4. Converting on read, writing on save

The conversion lives only in `averageSettings`. The form opens with the normalised settings, so saving writes `metric_kind: "average"` and all five fields in one batch. Until then an older goal behaves exactly as the conversion table says on every device, with no migration ops and no ordering concerns between devices.

| Stored as | Read as |
|---|---|
| `average` (no `metric_group`) | day · mean · skip · window since start |
| `running_average` | week · mean · skip · its window, target, direction, start |
| `daily_rating` | day · mean · skip · start 0 · target 10 |

Old Average of entries averaged entries, not days; reading it per day changes a score only when a day holds several entries. Recorded in the changelog.

### D5. Page and form

- **Form.** For Average: Source (By hand / From a habit, then a habit picker listing measured and amount habits; the unit comes from the habit), Per (Day/Week) and Combine (Total/Average) as segmented controls, If nothing logged (Skip / Count as [n]), Window (Since start / Last [n] weeks), Target with Above/Below, Start. The Daily rating option, Daily baseline and Habit points are removed.
- **Page.** Progress card: value / target with unit (`formatMinutes` for durations). Pace card: Achieving / Behind. Chart: `goalChart` gets an `average` case fed by `averageOf`'s buckets: a line of the rolling value at each bucket end, a dot per bucket, and a flat target line. A habit-sourced goal shows `HabitValues` (date, number, link to the habit) instead of `MetricHistory`.

### Interface budget

The form grows by three rows of settings for Average only and loses two (baseline, points). The page gains no chrome: the same three cards and one chart. No new shortcut, scroll region or sidebar destination.

## Risks / Trade-offs

- **[Scores of converted Running average goals change]** → From weeks kept to distance to target; the changelog and `docs/goals.md` say so, and the weekly dots keep the per-week view.
- **[Habit points disappear]** → Intentional (user decision); points links remain in the log, so a later change could read them again.
- **[A habit-sourced goal depends on `habit-measure`]** → Amount habits work without it; measured habits appear in the picker only once `habit-measure` ships. Archive order recorded in the proposal.
- **[Week start differs between devices]** → It is an account setting; buckets follow it, like habit periods do.

**Size:** no dependency; container image and runtime memory unchanged beyond the embedded bundle.

## Migration Plan

None on data. Deploy; older goals read through D4. Rollback to the previous binary: goals saved with the new fields still carry `metric_kind: "average"` and read as the old Average of entries, ignoring the new fields.
