# Proposal

## Why

The owner wants to answer "how strong am I right now?" (`fork/plans/2026-12-15-goals-stats-model.md`, question 3, M5, M7). An effort stat can't answer that. Strength isn't a score moved by points; it's a number you test (a squat 1RM). It holds while you keep training, and it fades slowly when you stop. The same goes for numbers you record most days, such as sleep or body weight: "how am I sleeping?" is the mean of recent nights, read as a level against a target.

This is the fourth of five changes in the plan. Measures gave the numbers, and stats gave effort stats. This change lets a stat read a measure.

## What Changes

- **A measured stat** reads a measure (a read, counted or automatic measure, or a habit number) and turns it into a level.
  - **zero** and **hundred** say which values are level 0 and level 100. For example, Squat 1RM 60 kg is 0 and 90 kg is 100, so 75 kg is 50.
    - Picking a goal on the measure fills them from the goal's start and target.
    - Changing the goal later does not move them. Raising your ambition must not drop the stat overnight.
  - For a measure where lower is better, zero is above hundred, and the same rule applies.
  - The level never goes below 0. It has no top, so 95 kg on a 90 kg target reads 117.
- **How it reads the measure** (`read`):
  - **Estimate** (the default, for numbers you test now and then, like a 1RM):
    - A reading sets the estimate, and the last tested value, to the reading.
    - With none of the stat's holding actions in the last 7 days, the estimate fades towards a floor, at a speed set by "How fast it fades": Slow, Normal (the default) or Fast.
    - A holding action stops the fade for 7 days from that day.
    - On a holding day below the last tested value, the estimate wins back a fifth of the gap. Going above the tested value needs a new reading.
  - **Average** (for numbers recorded most days, like sleep): the mean of the readings of the last 7 days. It doesn't fade or hold.
  - Automatic measures and habit numbers are always read as their latest value. They are recorded every day, so there is nothing to estimate.
- **Holding actions** are effects with **holds** in place of points: an activity, a habit (done or tiny), a task, or a label or project (done). Gym and Climbing hold Strength, but eating vegetables doesn't. A measured stat takes no points.
- **Bands** default to 25, 50, 75 and 100 for a measured stat, so Excellent means at or past your target. They can be moved, as on effort stats.
- **Screens:**
  - The stat form gains a kind choice: Effort or Measured.
  - A measured stat's form asks for:
    - the measure;
    - how to read it;
    - zero and hundred, filled from a goal on the measure;
    - the floor;
    - how fast it fades.
  - A measured stat's page shows the estimate in words: "Squat ≈ 83 kg (tested 90 kg, 3 weeks ago)".
  - Its effects section is "Held by", a list of holding actions.
  - "What moved it" shows readings, regaining days and the fade.
  - A stat with no reading yet shows no level, and one line saying a reading starts it.
- **Assistant, REST and `ot`:** `list_stats`, `stat_summary`, `GET /api/v1/stats` and `ot stats` show measured stats. They add the estimate, the tested value and its date, and the unit. A stat with no reading has a null level.
- **Guide:** the Stats guide gains a short "Measured stats" section with the Strength and Sleep examples.

## Capabilities

### Modified Capabilities

- `stats`: measured stats, holding actions and their bands, form, page and surfaces.

## Impact

- **Data:** additive op schema fields only.
  - New `stat` fields: `measure_id`, `read`, `fade`, `floor`, `zero` and `hundred`.
  - A new `effect` field: `holds`.
  - No migration and no new environment variable. Nothing is **BREAKING**.
- **Code:**
  - Levels: `web/src/lib/statLevel.ts` and `internal/stats`, with shared vectors.
  - Screens: the stat form, a stat's page and the effects editor.
  - Surfaces: the stat tools, the REST handler, `ot stats` and the CLI schemas.
  - Docs: `docs/stats.md`.
- **ROADMAP:** the fork's goals and stats plan, item 4. No upstream ROADMAP item.

## Out of scope

- Composite stats and the period breakdown: the next change, `stats-composite-trends`.
- A goal on a stat's level, such as "Health ≥ Good by June".
- Points on a measured stat, for example "Takeaway −1 Strength" (plan Q3: no).
- Re-basing zero and hundred when the goal changes, beyond editing them by hand.
