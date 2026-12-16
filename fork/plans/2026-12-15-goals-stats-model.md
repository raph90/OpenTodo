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

## Worked scenarios

Each change's tests and guides use these four.

**1. How healthy am I, and how did this week's choices affect it?**
- **Setup:**
  - Health (composite) = Nutrition 35%, Fitness 25%, Strength 20%, Sleep 20%.
  - Nutrition (effort): Pizza −3, Chocolate −1 per 20 g, Veg-heavy dinner +2.
  - Fitness (effort): Gym +3, Run +3 per 5 km.
  - Strength (measured, estimate): Squat 1RM, held by Gym.
  - Sleep (measured, average): Sleep hours.
- **Read it:** the Stats dashboard at 1 week. The period breakdown (M8) names each choice: "Pizza ×2 −6 Nutrition · Gym ×3 +9 Fitness · …".

**2. How am I progressing towards getting ready for my wedding?**
- **Setup:** a goal, "Wedding ready" by 14 June, with on-pace tracking, linking:
  - the Wedding project (weight 3)
  - a sub-goal Save £8k on Savings, a counted measure (weight 2)
  - a sub-goal Lose 5 kg on Body weight, a read measure (weight 1)
  - the task "Vows written" (weight 1)
  - optionally, Health ≥ Good by the date (stat → goal)
- **Read it:** the goal's page. Nothing new beyond measures.

**3. How much care am I taking of my relationships?**
- **Setup:** Relationships (composite) = Partner 40%, Family 30%, Friends 30%.
  - **Family** (effort, Months):
    - Call mum, a habit on Sundays: done +3, tiny +1, missed −2, skipped 0.
    - Saw family, an activity: +4.
  - **Friends** (effort, Months):
    - Called a friend +2, Met up +4.
    - #birthdays overdue −2 a day.
    - Days since "Tom" (an automatic measure) over 30: −2 a day.
  - **Partner** (effort, Weeks):
    - Date night, a habit: done +4, missed −2.
    - Quality time, an amount habit: +2 per 30 min.
- **Read it:**
  - The Stats dashboard: habits show kept commitments, activities show the care beyond them, and "days since" catches the person slipping.
  - A habit can feed by its strength instead, as a habit number ("Call mum › strength").

**4. How much am I working on high-value tasks?**
- **Setup:**
  - Focus (effort, Weeks):
    - +3 each P1 task done (cap +9 a day), +2 each #deep task done.
    - −1 each P1 task overdue, a day.
    - −2 per 30 min of Doomscrolling.
  - Automatic measures:
    - P1 share of tasks done (scope: a saved view "P1").
    - Minutes tracked on #deep, the last 7 days.
- **Read it:** Focus on the Stats dashboard, and the two measures' trends: "38% of what you finished was P1, up from 22%".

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
- New entity `measure`: title, unit, direction (higher or lower is better), icon, `kind`, created_at.
- **Two kinds:**
  - **Read:** you check the number and record it (Body weight, Squat 1RM). Its value is the latest reading. Only a reading moves it.
  - **Counted:** its value is the sum of what is logged into it since it began (Savings, km run, Takeaway spend). A reading can still set it outright (today's bank balance), and logs add from there.
  - **Automatic:** OpenTodo works the number out from what you have and do, and records it once a day, so it is never typed. The sources:

    | Source | Example |
    |---|---|
    | Inbox count | Inbox: 23 |
    | Overdue tasks in a scope | Overdue #admin: 4 |
    | Open tasks in a scope | Renovation open: 31 |
    | Tasks done in the last 7 days in a scope | Done this week: 18 |
    | **Share** of tasks done in the last 7 days that are in a scope | P1 share: 38% |
    | **Minutes tracked** in the last 7 days in a scope | Deep minutes: 540 |
    | **Days since** an activity or habit was last logged, optionally only logs whose note matches a word | Days since "Tom": 34 |

    **Scope:** everything, a project, a label, or a **saved view**. A view's filter can cover anything a view can express (priority P1, due this week, a label and a project together). The scope is read through the view's filter as it stands each day.

    A day's reading is taken at the owner's day start and recorded as an ordinary reading, so charts, goals ("Inbox zero by Friday", "≤ 5 overdue") and stats read it like any other. Past days are not back-filled: the series starts on the day the measure is made. The server records it, so it doesn't depend on a device being open.

  - **Habit numbers** are automatic measures too, but **computed, not stored**:

    | Number | Example |
    |---|---|
    | Streak | Call mum: 6 weeks |
    | Strength | Gym: 82 |
    | Rate over a period (1, 4 or 12 weeks) | Gym: 3.1 a week |
    | Amount over a period | Quality time: 3.5 h this week |

    - **Computed, not stored:** they come from the habit's own records through `web/src/lib/habits.ts` and `internal/habits`, the same code as the habit's page. A habit number is never recorded, has full history from the habit's first day, and always agrees with the habit's page.
    - **Nothing to create:** no `measure` row exists for one. Every picker that takes a measure (a stat's inputs, a goal's number, an effect's threshold) lists each habit's numbers under the habit ("Gym › strength", "Gym › rate per week"). They stay out of the measures list.
    - **How it's referenced:** a habit number is `habit:<task id>:<number>[:<weeks>]`, in the same place as a measure's id.
    - **What it makes possible:**
      - A stat reading a habit's strength is a measure input with a weight ("Family = 50% Call mum › strength + …"), the same link as Squat 1RM → Strength.
      - A goal on a habit number ("Gym 3 a week for 8 weeks", "Call mum: a 10-week streak by Christmas").
      - A threshold effect ("Call mum › streak under 1: −3 Family").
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

Everything that moves a stat or a measure is one new `effect` entity, from a source to a target:
- `source_kind`: `activity`, `habit`, `task`, `label`, `project`, `measure` or `stat`, and `source_id`
- `trigger`, for habit, label, project and measure sources:
  - **Habit:** one effect per trigger. `done` (a due day done), `tiny` (a tiny day; by default half of `done`'s points when no tiny effect is set), or `missed` (a due day that ended undone and not skipped; usually negative). A skipped day never moves anything. A habit's strength, streak or rate reaches a stat as a habit number (M2), not as a trigger.
  - **Label or project:** `done` (each task completed in it) or `overdue` (each day each of its tasks is overdue).
  - **Measure:** `over` or `under` a `threshold` (each day the measure's latest reading is past it).
- `cap`: optional, the most the effect adds or takes in one day
- `target_kind`: `stat`, `measure` or `goal`, and `target_id`
- one of: `points` (signed, on an effort stat), `holds` (bool, on a measured stat), `amount` (added to a counted measure or a goal's total), `weight` (a measure under a measured stat, a stat in a composite)

One entity serves both dashboards: the Activities dashboard edits an activity's effects (source = the activity), and a stat's page lists the effects that target it.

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
  - Habit:
    - `done`: `points` once per done day, scaled by amount for an amount habit (`points × amount ÷ habit_step`, as an activity).
    - `tiny`: its own points, or half of `done`'s.
    - `missed`: its points on the day after a due day ends undone and not skipped. The habit's own day-end rules decide it, as for its streak.
    - Skipped: nothing, always. Skip is how the owner says "this doesn't count".
    - Instead of day-by-day points, a stat can read the habit's strength as a weighted input: a habit number (M2) used like any measure. Its "What moved it" reads "Call mum › strength 82 → 74".
  - Task: `points` once, on the day it is completed.
  - Label or project, `done`: `points` for each task completed in it that day. `overdue`: `points` (usually negative) for each of its tasks overdue that day, so neglect pulls the stat down, not only inaction.
  - Measure, `over` or `under`: `points` each day the latest reading is past the threshold ("Inbox over 20: −3 a day").
  - **Daily cap:** each effect's total for a day stops at its `cap`, so clearing 20 small tasks in an afternoon doesn't outweigh a steady month.
  - **Rescheduling:** moving a task's date only counts through `overdue`, when the task is late.

**Example, Organisation** (effort, lasts Weeks, baseline 50):

```
+2  each #admin task done           (cap +8 a day)
−1  each #admin task overdue, a day (cap −5 a day)
+5  Weekly review (habit), each done week
−3  each day Inbox (automatic measure) is over 20
```
- The level is clamped to 0–100. An effort stat has nothing to measure against, so 100 is its natural top.

### M5. Measured stats: an estimate that fades without the actions that hold it

This is for stats on a measure, such as Strength on Squat 1RM.

**The estimate E:** in the measure's unit, for example kg.
- A reading sets E to the reading, and sets the last-tested value T.
- **Fading:** with none of the stat's holding actions in the last G days, E fades toward the floor F each day: `E = F + (E − F) × 0.5^(1/H)`.
- **Holding:** a holding action (an effect with `holds`) stops the fade for G days from that day.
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
- **Lower is better:** for a measure where lower is better, `zero` is above `hundred` and the same formula holds. For example, Overdue tasks has zero at 15 and hundred at 0, so 3 overdue reads 80.
- **Averaged measures don't fade:** for a measure recorded most days (sleep hours, body weight, resting heart rate), the stat's `read` setting is `average` and E is the mean of the last 7 days' readings, or of the days that have one. "Hold", fading and regaining don't apply. Sleep: 5 h → 0, 8 h → 100. The default is `estimate` (the fading estimate above), and the form suggests `average` when a measure has readings on most days.
- **Automatic measures don't fade:** a stat on one reads its latest reading as E directly. The measure is recorded every day, so there is nothing to estimate, and holding and regaining don't apply.
- Changing the goal's target does not move `zero` and `hundred` unless the owner chooses to re-base. Raising the ambition must not drop the stat overnight.
- Below `zero`, the level shows 0.

**The page reads both numbers:** "Squat ≈ 75 kg (tested 90 kg, 3 weeks ago)".

### M6. Composite stats

- A composite stat links other stats with weights, for example Health = Nutrition 40%, Strength 40%, Sleep 20%.
- Its level is the weighted mean of the members' levels.
- A member above 100 counts as 100, so one strong lift cannot hide poor eating.
- Its "What moved it" lists its members' changes, and each opens to the actions behind it (M8).

### M7. Bands

Five fixed names: Very bad, Bad, OK, Good, Excellent.
- **Effort and composite stats:** the boundaries are 20, 40, 60, 80, and the owner can move them, as in the earlier design (D5).
- **Measured stats:** the boundaries are 25, 50, 75, 100, so Excellent means at or past your target.

### M8. Trends: change over a period

- **Stat pages:** every stat page, the Stats list and the assistant's summary show the change over a period the page offers: 1, 4 or 12 weeks. For example, "Strength +11 in 4 wk".
- **Habits:** a habit's rate is a habit number (M2), so its trend is that measure's change over the period, shown on the habit's page and, when used, on the Stats dashboard's measures ("Gym › rate 3.1 a week, up from 2.0"). Nothing habit-specific is added.
- **Period breakdown:** for the chosen period, "What moved it" also gives one summary that sums the effects by action and follows them through composites, ending with the drift:
  > This week Health −2: Pizza ×2 −6 Nutrition · Gym ×3 +9 Fitness · Chocolate 140 g −7 Nutrition · slept 6.1 h avg −4 Sleep · drift +1
  - A composite member's share is scaled by its weight, so the parts add up to the composite's change (rounded, with the rest named "other").
  - It is shown at the top of a stat's page, on the Stats dashboard when a row is opened, and in the assistant's summary.
- **How:** all of it is read from series the app already computes. Nothing is stored.

### M9. Activities

Kept from the earlier design (D1, D6–D8):
- **What one is:** a habit with `habit_activity: true`, with no schedule, streak or reminders.
- **Logging:** in one tap, by amount, by name ("choc 45"), offline, on every surface.
- **Value per unit:** `habit_rate` and `habit_rate_unit`.
- **Totals:** the Average's "linked activities" source gives daily or weekly totals with a limit (≤ 600 treat kcal a day).

**Effects:** an activity's effects are a list, each one of:
- **Points on an effort stat:** Pizza −3 Nutrition, per usual serving.
- **Holding a measured stat:** Gym holds Strength.
- **Adding to a counted measure:** Pizza +£14 to Takeaway spend, or Saved +amount to Savings.
- **Counting towards a goal's total:** Pizza 1,200 kcal towards ≤ 600 treat kcal a day.

A Save £10k goal reads the Savings measure, whether the owner records the balance or logs each deposit. That replaces a separate running-sum source.

### M10. Two dashboards

No new sidebar destination: each dashboard is a tab in an existing space, so `MAX_PRIMARY_DESTINATIONS` stays as it is.

**Stats dashboard**, the **Stats** tab of the Goals space:
- **Period:** a switch for 1, 4 or 12 weeks, remembered on the device.
- **Stats:** one row per stat, composites first. Each row has the level, band, change over the period, a sparkline and, for a measured stat, its estimate ("Squat ≈ 83 kg, tested 90").
- **Over time:** one chart of the stats you tick, with band stripes behind.
- **Measures:** latest value and change over the period for each measure.
- One vertical scroller. The chart and the rows share it.

**Activities dashboard**, the **Activities** tab of the Habits space:
- **Library:** one row per saved activity, with its unit, usual serving, value per unit and its effects in one line ("−3 Nutrition · +£14 Takeaway spend").
- **New activity and editing:** name, icon, unit, usual serving, value per unit, then the effects list (M9). Each effect is a picker (stat, measure or goal) and a number, added and removed in place.
- **Logging:** a tap on a row logs its usual serving. A long press, right-click or the context-menu key asks for an amount.
- **Recent logs:** today's and yesterday's logs, each with Undo.
- **Quick log:** the chip row on the Habits screen (earlier design D7) stays.
- **A stat's page:**
  - **Header:** the level, the band, the period's change and one generated sentence on how it moves.
  - **Body:** the chart with band stripes, then "What moved it".
- **Activities row:** stays on the Habits screen, as in the earlier design (D7).
- **Habit and activity pages:** list the goals and stats they move (one "Moves" fact group).

### M13. Guides in the app

Each guide is a `docs/` page under 600 words, with `screens:` front matter, so `?` opens it from the screen it explains. Each ships in the change that builds its screen.

| Guide | Covers | Opened from | Change |
|---|---|---|---|
| **Goals, stats and measures** | The model on one page: achieve, maintain, record. A "you want → use" table and one example of each | Goals space, Stats tab | `stats` |
| **Measures** | Read or counted, recording a reading, how goals and stats use them | A measure's page | `measures` |
| **Activities** | Activity or habit; saving one; effects; logging ("choc 45", phone, offline, two devices) | Activities tab, chip row | `activities` |
| **Stats** | Effort, measured and composite; fading and regaining in plain words; bands; "What moved it"; Strength and Nutrition worked end to end | Stats dashboard, a stat's page | `stats`, extended by the next two |

- **Empty states:** an empty Stats or Activities tab shows one line and a link to its guide. Nothing more.
- **Existing pages:** `goals.md`, `habits.md`, `mcp.md` and `cli.md` each get one line and a link.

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
| `measure` | new | title, unit, direction, icon, kind (read, counted or automatic), auto_source, auto_scope_kind (all, project, label, view), auto_scope_id, auto_match, created_at, deleted_at |
| `goal_metric_entry` | + | `measure_id` |
| `goal` | + | `metric_measure_id` |
| `stat` | new | title, icon, colour, kind, baseline, hold, bands, measure_id, floor, zero, hundred, fade, created_at, position, deleted_at |
| task (habit) | + | `habit_activity`, `habit_rate`, `habit_rate_unit` |
| `effect` | new | source_kind, source_id, target_kind, target_id, trigger (done, tiny, missed, overdue, over, under), threshold, cap, points, holds, amount, weight, position, created_at, deleted_at |
| `stat` (measured) | | + `read` (estimate or average) |
| `goal_link` | + | `target_kind: "stat"` (a goal on a stat's level) |

`goal_link.points` and the `balance` goal kind from the earlier spec are dropped: effects live on `effect`. An activity's total towards a goal (≤ 600 kcal a day) is an `effect` with an `amount`, so the Average's linked-activities source reads effects, not `goal_link`.

**Scope:** stats and measures are personal, like goals.

## Plan: five changes, in order

1. **`measures`**: the entity, read, counted and automatic (M2), the daily server job that records automatic readings (inbox, overdue, open, done, share, minutes tracked, days since; scoped by project, label or saved view), habit numbers (streak, strength, rate, amount) computed with full history and listed in every measure picker, migrating goal entries, a measure's page and recording a reading, MCP, REST and `ot`, and the Measures guide. Goals look the same.
2. **`activities`**: the activity flag, the Activities dashboard and effects on measures and goals (M9, M10), logging, the chip row, "Log activity…", the linked-activities total, and the Activities guide.
3. **`stats`**: the entity, effort stats (M4), bands (M7), the Stats dashboard and a stat's page (M10), effects from activities, habits (done, tiny, missed, amount-scaled), tasks, labels and projects (with triggers and daily caps) and measure thresholds, MCP, REST and `ot`, and the Stats and "Goals, stats and measures" guides.
4. **`stats-measured`**: measured stats (M5), with holds, fading and regaining, averaged measures (sleep, weight), and the zero and hundred points from the goal.
5. **`stats-composite-trends`**: composite stats (M6), change over a period on stats and habits, and the period breakdown through composites (M8).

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
- **Q5. Automatic readings and shared projects.** An automatic measure scoped to a shared project counts the tasks the owner can see. Is it the owner's own measure, never shared? Recommendation: yes, measures are personal like goals.
