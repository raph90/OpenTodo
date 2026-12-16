# Design

## Context

- **The plan:** `fork/plans/2026-12-15-goals-stats-model.md` (M9 activities, M10 the Activities dashboard, M11 surfaces, M13 guides). This is change 2 of 5. It reuses decisions D1 and D6–D8 of the superseded `activity-scores` draft (local branch `fork/activity-scores`, never pushed), adapted to the measures model.
- **Habits today:**
  - A habit is a `task` with a recurrence.
  - An amount habit has a daily target `habit_amount`, a step `habit_step` and a unit `habit_unit`.
  - Each device adds to its own `habit_tally` row for a day (`tallyId(series, date, device)`), so offline logs never overwrite each other (habit-targets D2).
  - `planAmount` (`web/src/lib/habitAmounts.ts`) writes the tally and checks the day in when the sum reaches the target. It returns null when `habit_amount` is 0.
- **Measures (change 1, PR #78):**
  - A counted measure's value is the sum of amounts since its latest set value (`measureValueAt`), in `web/src/lib/measures.ts` and its Go twin `internal/measures`.
  - An automatic "days since" measure reads a habit's occurrence records.
- **Average goals:**
  - `goalAverage.ts` takes daily values from a source (`entries` or `habit`), then groups, combines, fills and windows them.
  - Its `metric_source` field is a string, so a new source is additive.
- **The Goals space** switches Goals and Measures with a `SegmentedControl` in the header (measures D6). The Habits space has no switch yet.

## Goals / Non-Goals

**Goals:**
- One-tap logging of things that just happen, offline, on every surface.
- An activity moves counted measures and Average goals, with one model (`effect`) that `stats` will extend.
- No habit view, reminder or habit number ever shows an activity.
- The same numbers in the app, the assistant, REST and `ot`.

**Non-Goals:**
- Stats and effects on them; effects from habits, tasks, projects or labels.
- Per-log timestamps or a log-by-log history: a day's total is the unit.
- Effects on read or automatic measures.

## Decisions

### D1. An activity is a habit with `habit_activity: true`

**Choice:**
- An activity reuses the habit entity (`task` with `habit_*` fields): title, icon, colour, unit (`habit_unit`), usual serving (`habit_step`), tallies, notes, trash.
- It has no recurrence and `habit_amount` stays 0.
- One new field: `task.habit_activity` (bool, default false, not content).
- One predicate, `isActivity(task)` on the web and `habits.IsActivity` in Go, removes activities from every habit view and reader:
  - web: `useHabitsModel`, the board, overview, Today strip and deck, week at a glance, calendar, weekly review, habit pickers, habit numbers;
  - Go: `internal/habits` readers, streaks and strength, reminders, the habit job, `list_habits`, `get_habit`, `log_habit`.
- A test renders each habit view with an activity present and finds it absent, and a Go test lists each reader.

**Alternative:** a new `activity` entity.
**Why not:** it would rebuild tallies, sync scope, trash and notes. The cost of reuse is the filter, kept to one predicate.

**Old clients:** a client that doesn't know `habit_activity` sees a habit with no recurrence, which it already shows as unscheduled. Acceptable for a fork-only change.

**Not in task lists.** An activity has no project or date, so the Inbox rule would list it. It counts as placed (its place is the Activities tab) in `inbox.ts` and its Go twin, and filter views leave it out, as they do a graduated habit.

### D2. Logging writes the device's own tally

**Choice:**
- A log adds its amount to this device's `habit_tally` row for the day, as an amount habit's press does, without any check-in.
- A new `planActivityLog(series, tallies, date, how, device, now, today)` in `web/src/lib/activities.ts`, next to `planAmount`. `how` is `{add}` or `{exact}` (editing a day's total), with the own tally never below zero (`ownForExact`).
- Undo subtracts the log's amount from the same row.
- The day's total is the sum of the day's tallies across devices.
- Server writes (REST, MCP, `ot`) use the same plan in Go, against the server device's own tally, through `ApplyStrict` and `NotifyApplied`.

**Why not a row per log:** tallies already converge offline, and a day's total is what every reader needs. The cost: the Activities tab shows today's and yesterday's totals, not a list of individual logs (M10 asked for "recent logs"). Undo still works through the toast.

### D3. The `effect` entity

**Choice:** a new personal entity, with an id unique on the server:

| Field | Kind | Meaning |
|---|---|---|
| `source_kind` | string | `"activity"` in this change |
| `source_id` | string | the activity's task id |
| `target_kind` | string | `"measure"` or `"goal"` in this change |
| `target_id` | string | the target's id |
| `amount` | number | per unit logged, may be negative |
| `position` | number | order on the activity's page |
| `created_at`, `deleted_at` | | as any entity |

- No content fields: an effect is ids and a number, so it needs no encryption.
- `stats` adds `"stat"` as a target kind and its own fields (points, trigger, holds, cap) additively, as the plan's data model lists.
- An effect whose source or target is deleted is skipped by every reader, and comes back when they are restored.
- Validation (`effectWriteOK` on the server, the form on the web): a measure target must be a counted measure; a goal target must be an Average goal with source `activities`; the source must be an activity.

**Alternative:** effects as fields on the activity (`habit_effects` list).
**Why not:** a list field converges as a whole, so two devices adding effects offline would lose one. Rows converge one by one.

### D4. Activity amounts are worked out, never stored

**Choice:**
- `activityAmounts(targetKind, targetId, effects, tasks, tallies)` returns, per day, `Σ total(activity, day) × effect.amount` with the contributing activities, in `web/src/lib/activities.ts` and `internal/measures` (Go twin).
- **Counted measures:** `measureReadings` merges one virtual add reading per day and activity, with `source: "activity"` and the activity's title. `measureValueAt` applies a day's set value after that day's activity amounts, so a set value "includes the day" (spec scenario).
- **Average goals:** `goalAverage.ts` gains `source: 'activities'` (`metric_source: "activities"`), whose daily values are those amounts, with empty days filled as 0.
- Shared vectors (`activities.vectors.json`) pin web and Go: Savings £3,170, the set-includes-day case, treat kcal 238.5, takeaways £56.

**Alternative:** write a `goal_metric_entry` reading on each log.
**Why not:** two rows to keep in step on every log, edit and undo, offline on two devices, and effects added later wouldn't apply to past logs.

**Trade-off:** an effect added or changed applies to every past log. That's what the owner expects for "Takeaway spend" and "treat kcal". A future "from this date" option could narrow it.

### D5. "Days since" reads tallies

The `since` source counts the last day with a total above zero, from tallies as well as occurrence records. This also fixes Copilot's finding on PR #78 that partial amount days were missed.

### D6. Screens

**Habits space:** a `SegmentedControl` "Habits | Activities" in the header actions, as in the Goals space. The title names the tab. The tab is stored with `createStoredValue('ot.habits.tab')`. Routes: `/habits/activities` and `/habits/activities/<id>`.

**Activities tab** (one vertical scroller):
- Rows: icon, name, usual serving and unit, effects in one line (muted), today's total on the right.
- A tap on a row logs the usual serving. A long press, right-click or the context-menu key opens a small amount dialog (amount, day). A chevron opens the activity's page.
- "Today" and "Yesterday" groups list each activity with a total; a tap opens the total's editor.
- New activity is the header's primary action. The empty state is one line and "How activities work".

**An activity's page:** header with the name; Edit and Delete in the overflow menu. Facts: "Last 4 weeks" (total) and "Moves" (effects, each with its amount and target, editable in place, plus Add effect, which picks a counted measure or an Average goal from activities). Then a bar chart of daily totals (4 weeks), then history by day with editable totals.

**Chip row on the Habits screen:** one sideways-scrolling line of chips in the content under the title (not chrome), absent when there are no activities. Same on the phone's Habits screen.

**Command menu:** "Log activity…" registered in `palette/registry.ts` with no default shortcut. It parses `name [amount][unit]` with `parseActivityInput`, matching as the spec says.

**Goal form:** Average's source picker gains "From activities". Choosing it shows the goal's effects as rows (activity, amount) with Add; they are saved with the goal.

**Interface budget:**
- Chrome stays 2 rows: the tab switch sits in the existing header actions.
- One vertical scroller per screen; the chip row scrolls sideways inside the content.
- No new sidebar destination.
- Fact groups on an activity's page: 2 (Last 4 weeks, Moves), under the limit of 4.
- No new shortcut.

### D7. Assistant, REST, CLI

**MCP** (`internal/agenttools/read_activities.go`, `write_activities.go`):
- `list_activities`: id, `untrusted_text{title, unit}`, usual serving, today's total and effects (target kind, id, title, amount).
- `create_activity`: title, unit, usual serving, icon, and effects by target id.
- `log_activity`: id or name, optional amount (default the usual serving) and date (default today, never later). Answers with the day's new total. Name matching as the spec says.
- The in-app assistant leaves the three out (`notInApp`), as for measures, until its disclosure names activities.

**REST** (`internal/httpapi/activities.go`): the four routes in the spec, through `routes.handle` with the default signed-in policy, as habit logging is. Writes count against the demo write budget. Agent tokens reach the log routes through `log_activity`, like `record_measure`.

**Encrypted accounts:** titles are ciphertext on the server, so logging by name is refused with "log by id". `list_activities` returns titles as placeholders, as `list_habits` does.

**`ot`** (`internal/cli/cmd_activities.go`): `ot activities` and `ot log <name> [amount] [--date]`, with the same local matching on decrypted titles.

### D8. The guide

`docs/activities.md`, under 600 words, `screens: [habits-activities, activity]`, `specs: [activities]`:
1. Activity or habit: log it when it happens, or do it on a schedule.
2. Make one: name, unit, usual serving, with three examples (Chocolate g 20, Doomscrolling min 30, Takeaway portion 1).
3. Log one: tap, an amount, Undo, "Log activity…" (`choc 45`), phone, offline, two devices.
4. Effects: on a counted measure (Takeaway spend, Savings) and on a goal from activities (≤ 600 treat kcal a day), with a link to `measures.md` and `goals.md`.

## Data model impact

| Entity | Field | Kind | Default |
|---|---|---|---|
| `task` | `habit_activity` | bool | false |
| `effect` (new) | `source_kind`, `source_id`, `target_kind`, `target_id`, `amount`, `position`, `created_at`, `deleted_at` | | |
| `goal` | `metric_source` gains the value `"activities"` | string | `""` |

- Additive only; no rename or removal. Regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, the v1 surface and OpenAPI.
- `effect` is personal: in the owner's scope only, exported, trashed with its source.
- **Image and memory:** no dependency. Worked-out amounts cost one pass over a target's activities' tallies, memoised per logs version.

## Risks / Trade-offs

- **Activities leaking into habit views or numbers.** One predicate on each side, plus the view-by-view test and the Go reader list.
- **Web and Go disagreeing on amounts.** Shared vectors, run by both.
- **Retroactive effects surprise someone.** Stated on the activity's page under Moves ("Applies to every log").
- **No per-log list.** Totals per day are editable, and Undo covers the common mistake. If the owner misses a log list, per-log rows can come later without changing effects.
- **Encrypted accounts:** logging by name needs titles the server can't read; refused clearly, and `ot` matches locally.
