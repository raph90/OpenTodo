# Proposal

## Why

The owner wants to answer two more questions (`fork/plans/2026-12-15-goals-stats-model.md`, questions 2 and 4, M6, M8, M10):
- "how healthy am I right now?";
- "how much better have I been doing over the last few weeks?".

Health isn't one measure or one set of actions. It's Nutrition, Fitness, Strength and Sleep together. And a change is only useful when it says what caused it: "Health −2 this week: Pizza ×2 −6 Nutrition · Gym ×3 +9 Fitness · …".

This is the last of five changes in the plan. It builds on effort stats (`stats`) and measured stats (`stats-measured`).

## What Changes

- **A composite stat** combines other stats with weights. For example, Health = Nutrition 35%, Fitness 25%, Strength 20% and Sleep 20%.
  - Its level is the weighted mean of its members' levels.
  - A member above 100 counts as 100, so one strong lift can't hide poor eating.
  - A member with no level yet is left out, and the other weights are scaled up.
  - A member can be a composite itself, but a stat can never contain itself.
  - Bands default to 20, 40, 60 and 80.
- **The period breakdown:** for the chosen period (1, 4 or 12 weeks), every stat's page, the assistant's summary and an opened row on the Stats tab give one line. That line sums the change by action, follows composites down to their members' actions, and ends with the drift:
  > Health −2: Pizza ×2 −6 Nutrition · Gym ×3 +9 Fitness · Sleep −4 · drift +1
  - A composite member's share is scaled by its weight, so the parts add up to the composite's change. Rounding leftovers are named "other".
  - A measured stat's share is named after its measure.
- **Over time:** the Stats tab gains one chart of the stats you tick, over the period, with band stripes. The ticks are remembered on the device.
- **Habit trends:** a habit's page shows its rate over the last 4 weeks against the 4 weeks before ("3.1 a week, up from 2.0").
- **Screens:**
  - The stat form gains Composite as a kind. A composite's page has **Made of** (members and weights, edited in place) in place of Effects.
  - The Stats tab lists composites first.
- **Assistant, REST and `ot`:**
  - Composites gain `members` (each with its weight and share).
  - Every stat summary gains `breakdown`.
  - `ot stats <name>` prints the breakdown line.
- **Guide:** the Stats guide gains "Composite stats and what changed", with the Health example.

## Capabilities

### Modified Capabilities

- `stats`: composite stats, the period breakdown, the Over time chart.
- `habits`: a habit's page shows its rate trend.

## Impact

- **Data:**
  - A new `effect.weight` field, used by `source_kind: "stat"` effects that target a composite.
  - `stat.kind` accepts `composite`.
  - Additive only. No migration, no new environment variable, nothing **BREAKING**.
- **Code:**
  - Levels and breakdown: `statLevel.ts`, `internal/stats` and the vectors.
  - Screens: the stat form, page and tab, and the habit page.
  - Surfaces: the stat tools, the REST handler, `ot stats` and the CLI schemas.
  - Docs: `docs/stats.md`.
- **ROADMAP:** the fork's goals and stats plan, item 5. No upstream ROADMAP item.

## Out of scope

- A goal on a stat's level ("Health ≥ Good by June").
- A Measures section on the Stats tab: the Measures tab already shows each measure's latest value and change.
- A period switch on the habit page: it uses 4 weeks.
