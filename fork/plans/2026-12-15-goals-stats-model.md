# Goals, stats, measures and actions: the model

Fork design, 2026-12-15. It replaces the local `activity-scores` change (branch `fork/activity-scores`, never pushed). OpenTodo task 2e92fa3e ("A way to monitor my overall health"). This page decides the model. Each part ships as its own OpenSpec change (see Plan).

## Goal

The owner wants to answer, from what they already do and log:

1. How healthily am I eating, over time?
2. How healthy am I right now?
3. How strong am I right now?
4. How much better have I been doing with my fitness goals over the last few weeks?
5. How far am I towards my financial goals?

It must also let them log something when it happens (a takeaway, 45 g of chocolate) and see it move what they track.

**Success:** each question has one place in the app that answers it with a number and its trend, and every number can say what moved it.

## The model

**Things you track:**

| Thing | Meaning | Example |
|---|---|---|
| **Goal** | Something to achieve: a target, maybe a date | Squat 90 kg · Save £10k · Finish the flat |
| **Stat** | Something to maintain: where you are now, and it fades without care | Strength · Nutrition · Health |
| **Measure** | A number you check and record | Squat 1RM · Body weight · Savings balance |

**Things you do (actions):**

| Action | When | Example |
|---|---|---|
| **Task** | Once, then it's done. Projects and labels group tasks | Book physio · File tax return |
| **Habit** | On a schedule, repeatedly | Gym Mon/Wed/Fri |
| **Activity** | Whenever it happens, logged with an amount | Takeaway · Chocolate 45 g · Doomscrolling 30 min |

**Links:**

```
           ┌── Task ──────┐   (projects and labels group tasks)
Actions ───┼── Habit ─────┼──> Goal   achieve: linked items %, or a measure against a target
           └── Activity ──┴──> Stat   maintain: a level now that fades
                                 ↑
Measure ── readings ─────────────┴──> Goal
Stat ──> Stat (composite)        Stat ──> Goal ("Strength to Excellent")
```

**How the five questions are answered:**

| Question | Answer |
|---|---|
| 1. Eating over time | The Nutrition stat (effort), moved by food activities; its chart shows the trend |
| 2. Healthy now | The Health stat (composite) of Nutrition, Strength, Fitness and Sleep |
| 3. Strong now | The Strength stat (measured) from the Squat 1RM measure, held by Gym |
| 4. Better over N weeks | The change in any stat or habit over a period you pick: "Strength +11 in 4 wk" |
| 5. Financial progress | A goal on the Savings measure (or a running sum of logged savings) against £10k |

## Decisions

### M1. Goals stay as they are

- A goal is still measured in one of two ways:
  - **By linked items** (tasks, projects, labels, habits, sub-goals), weighted, with a success target.
  - **By a number** against a target: today the goal's own entries or its Average.
- Projects and labels keep linking to goals unchanged.
- The only change is under the hood (M2): a goal's number comes from a measure.
- **Why:** every goal the owner has keeps working and looks the same.

### M2. A measure is its own entity; its readings are today's goal entries

**Choice:**
- New entity `measure`: title, unit, direction (higher or lower is better), icon, created_at.
- `goal_metric_entry` gains `measure_id`. The entries table stays, and a reading is an entry with a `measure_id`.
- A goal gets `metric_measure_id`. A goal with a manual metric reads its measure's readings.
- **Migration:** one server pass, as ops. It creates a measure for each goal with a manual metric, sets the goal's `metric_measure_id`, and sets `measure_id` on its entries.
- Old clients keep reading `goal_id` on the entries. The pass leaves it in place.

**Why:** "Squat 1RM" is read by the Squat 90 kg goal and the Strength stat. Body weight may feed three things. A reading recorded once must reach all of them.

**Alternative:** a new `measure_reading` entity. **Why not:** it duplicates the entries table and its screens (Correct a metric entry, history, charts) for no gain. The op schema stays additive.

### M3. A stat is its own entity, not a goal kind

**Choice:** new entity `stat` with:
- title, icon, colour, created_at, position
- `kind`: `effort`, `measured` or `composite` (M4–M6)
- the settings of its kind

Links go in a new `stat_link` entity:
- `stat_id`
- `target_kind`: `habit`, `activity`, `task`, `measure` or `stat`
- `target_id`
- `points` (signed number) or `holds` (bool)
- `weight` (number)

**Why not a goal kind** (the earlier spec's choice): stats and goals behave in opposite ways. A goal achieves a target by a date and can finish. A stat maintains a level now, fades and never finishes. Forcing one into the other made the spec awkward (a 0–100 cap, progress meaning "level").

**What a stat still shares with goals:** the chart, history and calculation-panel components, as components rather than as data.

### M4. Effort stats: a level from what you do

This is for stats with no measure, such as Nutrition and Focus.
- A level from 0 to 100, starting at a baseline (default 50) on the day the stat is made.
- **Two-speed drift**, kept from the earlier design (D3):
  - The level is `baseline + fast + slow`.
  - Each day the fast part halves every 5 days, and the slow part every 14, 42 or 120 days ("How long it lasts": Days, Weeks or Months).
  - Each effect then adds half its points to each part.
- **Effects:**
  - Activity: `points × amount ÷ usual serving`.
  - Habit: `points` once per done day (skipped and tiny days add nothing).
  - Task: `points` once, on the day it is completed.
- The level is clamped to 0–100. An effort stat has nothing to measure against, so 100 is its natural top.

### M5. Measured stats: an estimate that fades without the actions that hold it

This is for stats on a measure, such as Strength on Squat 1RM.

**The estimate E:** in the measure's unit, for example kg.
- A reading sets E to the reading, and sets the last-tested value T.
- **Fading:** with none of the stat's holding actions in the last G days, E fades toward the floor F each day: `E = F + (E − F) × 0.5^(1/H)`.
- **Holding:** a holding action (a stat link with `holds`) stops the fade for G days from that day.
- **Regaining:** on a holding day with E below T, E closes a share of the gap to T: `E += (T − E) × R`. You regain lost strength faster than you build new. Going above T needs a new reading.

**Settings:**
- The floor F, by default the linked goal's start.
- "How fast it fades", with three choices:

  | Choice | Half-life H | 90 kg, floor 60: after 3 weeks off | after 6 weeks off |
  |---|---|---|---|
  | Slow | 63 days | ~86 kg | ~80 kg |
  | Normal | 35 days | ~83 kg | ~75 kg |
  | Fast | 14 days | ~75 kg | ~65 kg |

  The first 7 days off are the grace period, so "3 weeks off" is 14 days of fading.

- Grace G: 7 days.
- Regain R: 0.2 per holding day, so three sessions win back about half the loss.
- The form shows each choice as its own example. The default is open (Q1).

**The level:**
- `100 × (E − zero) ÷ (hundred − zero)`.
- `zero` and `hundred` default to the linked goal's start and target (60 kg and 90 kg). So hitting the goal is 100, 95 kg is 117, and nothing caps it above.
- Changing the goal's target does not move `zero` and `hundred` unless the owner chooses to re-base. Raising the ambition must not drop the stat overnight.
- Below `zero`, the level shows 0.

**The page reads both numbers:** "Squat ≈ 75 kg (tested 90 kg, 3 weeks ago)".

### M6. Composite stats

- A composite stat links other stats with weights, for example Health = Nutrition 40%, Strength 40%, Sleep 20%.
- Its level is the weighted mean of the members' levels.
- A member above 100 counts as 100, so one strong lift cannot hide poor eating.
- Its "What moved it" lists its members' changes.

### M7. Bands

Five fixed names: Very bad, Bad, OK, Good, Excellent.
- **Effort and composite stats:** the boundaries are 20, 40, 60, 80, and the owner can move them, as in the earlier design (D5).
- **Measured stats:** the boundaries are 25, 50, 75, 100, so Excellent means at or past your target.

### M8. Trends: change over a period

- **Stat pages:** every stat page, the Stats list and the assistant's summary show the change over a period the page offers: 1, 4 or 12 weeks. For example, "Strength +11 in 4 wk".
- **Fitness habits:** a habit's page shows its rate over the same periods against the period before ("Gym 3.1 a week, up from 2.0").
- **How:** both are read from series the app already computes. Nothing is stored.

### M9. Activities

Kept from the earlier design (D1, D6–D8):
- **What one is:** a habit with `habit_activity: true`, with no schedule, streak or reminders.
- **Logging:** in one tap, by amount, by name ("choc 45"), offline, on every surface.
- **Value per unit:** `habit_rate` and `habit_rate_unit`.
- **Totals:** the Average's "linked activities" source gives daily or weekly totals with a limit (≤ 600 treat kcal a day).

New here:
- **Running sum:** a goal measured by a number can take a running sum of linked activities since the goal began, for example "Saved £" logs towards Save £10k (question 5 without a measure).

### M10. Where stats live

- **Stats page:** stats get a **Stats** page inside the Goals space, as a second tab beside Goals. It reads like a character sheet: level, band and change for each stat, with composites first.
- **No new sidebar destination:** `MAX_PRIMARY_DESTINATIONS` stays as it is.
- **A stat's page:**
  - **Header:** the level, the band, the period's change and one generated sentence on how it moves.
  - **Body:** the chart with band stripes, then "What moved it".
- **Activities row:** stays on the Habits screen, as in the earlier design (D7).
- **Habit and activity pages:** list the goals and stats they move (one "Moves" fact group).

### M11. Assistant, REST and CLI

Each change adds its own tools, routes and `ot` commands.

**Stats:**
- MCP: `list_stats` and `stat_summary`.
- REST: `/api/v1/stats`.
- `ot`: `ot stats`.

**Activities:** `log_activity` and `ot log`, as in the earlier design (D8).

**Measures:**
- MCP: `record_measure`.
- REST: `/api/v1/measures`.
- `ot`: `ot measure "Squat 1RM" 92.5`.

**Rules for every one:**
- Auth by default.
- `.demoDenied()` on writes.
- Writes go through `ApplyStrict` with the assistant's author.

### M12. Calculation in one place, twice

- Every stat's level is a pure function of its settings, links, readings and logs.
- It lives in `web/src/lib/stats.ts`, with a Go twin in `internal/stats`.
- `stats.vectors.json` holds shared cases, run by both test suites, as `habits.vectors.json` is.
- The server needs the level for the assistant, REST and `ot`.

## Data model

All of this is additive. Defaults keep today's behaviour.

| Entity | New or changed | Fields |
|---|---|---|
| `measure` | new | title, unit, direction, icon, created_at, deleted_at |
| `goal_metric_entry` | + | `measure_id` |
| `goal` | + | `metric_measure_id`; a running-sum source value for `metric_source` |
| `stat` | new | title, icon, colour, kind, baseline, hold, bands, measure_id, floor, zero, hundred, fade, created_at, position, deleted_at |
| `stat_link` | new | stat_id, target_kind, target_id, points, holds, weight, position, created_at, deleted_at |
| task (habit) | + | `habit_activity`, `habit_rate`, `habit_rate_unit` |
| `goal_link` | + | `target_kind: "stat"` (a goal on a stat's level) |

`goal_link.points` and the `balance` goal kind from the earlier spec are dropped: effects live on `stat_link`.

**Scope:** stats and measures are personal, like goals.

## Plan: five changes, in order

1. **`measures`**: the entity, migrating goal entries (M2), a measure's page and recording a reading, and MCP, REST and `ot`. Goals look the same.
2. **`activities`**: the activity flag, logging, the Activities row, "Log activity…", the linked-activities total and the running sum (M9). This is most of the earlier spec, minus scores.
3. **`stats`**: the entity, effort stats (M4), bands (M7), the Stats tab and a stat's page (M10), effects from activities, habits and tasks, MCP, REST and `ot`, and the guides.
4. **`stats-measured`**: measured stats (M5), with holds, fading and regaining, and the zero and hundred points from the goal.
5. **`stats-composite-trends`**: composite stats (M6), and change over a period on stats and habits (M8).

**Why this order:**
- Each change stands alone and is useful by itself.
- Measures come first because both goals and measured stats read them.
- Activities come before stats so there is something to log.

## Open questions

- **Q1. Default fade speed for measured stats.**
  - The owner's example (90 → 75 kg in 3 weeks) is Fast.
  - Studies generally find strength holds for a few weeks off, which suggests Normal or Slow.
  - Recommendation: default Normal, with Fast one tap away.
- **Q2. Which actions hold a measured stat.**
  - Recommendation: the owner picks them per stat with `holds` (Gym and Climbing hold Strength). Not anything with positive points, which would let "Ate vegetables" hold Strength.
- **Q3. Can measured stats also take points?** For example, Takeaway −1 Strength.
  - Recommendation: no. A measured stat moves by readings, fading and regaining only, which keeps it explainable.
- **Q4. Stats on a phone.** The Goals space on the phone gains the same Stats tab. Confirm before the `stats` change.
