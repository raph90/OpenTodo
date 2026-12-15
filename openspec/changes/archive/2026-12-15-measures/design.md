# Design

## Context

- **How a goal measures a number today** (`web/src/lib/goals.ts`, `goalAverage.ts`):
  - A goal with a manual metric has `metric_kind` set:
    - `total` sums its entries dated within the goal's window.
    - `latest` and `milestone` read the latest entry.
    - `average`, `running_average` and `daily_rating` go through `goalAverage.ts`.
  - Entries are `goal_metric_entry` rows (`goal_id`, `date`, `value`, `note`), selected with `e.goal_id === goal.id`.
  - `metric_source: "habit"` already reads a measured habit's values instead of entries.
- **Goals are personal and client-computed.**
  - `goal`, `goal_link` and `goal_metric_entry` are in `uniqueIDs` (`internal/sync/idhome.go`).
  - The server has no goal routes or tools, and computes no progress.
- **Server packages to reuse:**
  - `internal/habits` computes a habit's numbers: `Compute`, `Days`, `KeptDays`, strength.
  - The `habit-goal-trends` change adds the kept rate over a period on the web.
  - `internal/filter` evaluates a view's query on the server (`Evaluate`).
  - `internal/timetrack` holds tracked minutes.
  - `internal/jobs` runs a tenant's background work.
  - `internal/digest` already resolves a user's zone and day start (`LogicalDay`, `DayStart`).
- **The plan:** `fork/plans/2026-12-15-goals-stats-model.md` (M2, M11, M13). This change is item 1 of 5.

## Goals / Non-Goals

**Goals:**
- One measure is read by any number of goals now, and by stats later.
- Every existing goal gives the same numbers after the change.
- Automatic measures record without a device open.
- Habit numbers have full history and never disagree with the habit's page.

**Non-Goals:**
- Stats, activities and effects.
- Back-filling automatic measures.
- Importing readings.
- Sharing measures.
- Measures in the Today trackers. A goal on a measure is already pinnable.

## Decisions

### D1. Readings stay `goal_metric_entry` rows

**Choice:**
- `goal_metric_entry` gains two fields:
  - `measure_id` (nullable string)
  - `mode`: `""` is a reading. On a counted measure it is an amount added, as a `total` goal's entries always were, so existing entries need no rewrite. `"set"` sets a counted measure's value outright.
- A reading of a measure is an entry with that `measure_id`.
- One selector replaces every `e.goal_id === goal.id` filter: `readingsOf(goal, entries)` in `web/src/lib/measures.ts`. It returns entries whose `measure_id` is the goal's `metric_measure_id`. For a goal with no `metric_measure_id` yet, it returns entries whose `goal_id` is the goal's.

**Alternative:** a new `measure_reading` entity.
**Why not:** it would duplicate the table, its sync scope, the trash, e2ee fields (`note`), the MetricHistory editor and Correct a metric entry. A field on the existing row is additive.

### D2. The `measure` entity

**Fields:**

| Field | Kind | Default |
|---|---|---|
| `title` | string, content | `""` |
| `unit` | string | `""` |
| `icon` | string | `""` |
| `direction` | `up` or `down` | `up` |
| `kind` | `read`, `counted` or `automatic` | `read` |
| `format` | `number`, `duration` or `percent` | `number` |
| `places` | number: decimal places for `number`, 0–3 | `1` |
| `auto_source` | `inbox`, `overdue`, `open`, `done7`, `share7`, `minutes7` or `since` | `""` |
| `auto_scope_kind` | `all`, `project`, `label` or `view` | `""` |
| `auto_scope_id` | nullable string | `null` |
| `auto_match` | string, content: the word for `since` | `""` |
| `auto_target_id` | nullable string: the habit or activity for `since` | `null` |
| `position`, `created_at`, `deleted_at` | as other entities | |

**Rules:**
- Personal and in `uniqueIDs`, as a goal is.
- `title` and `auto_match` are e2ee content fields.
- Deleting a measure is a soft delete with Undo, as for goals (which have no Trash listing). Readers skip readings of a deleted measure, so they hide and come back with it.

**Units and formats:**
- Values are op numbers (IEEE doubles), so fractions need nothing new.
- `format` and `places` only affect input and display.
- `formatMeasure(measure, value)` and `parseMeasure(measure, text)` live in `measures.ts`:
  - **Duration** reuses `lib/duration.ts` and the goals' existing `h:mm` display (`DURATION_UNIT`). It accepts `1:30`, `1h 30m`, `90m` and `1.5h`.
  - **Number** parses with the locale's decimal separator, rounds only for display, and puts a currency-symbol unit first (`Intl.NumberFormat` with the owner's locale).
- **Server:** the Go twin formats the same way for MCP, REST and `ot`. A REST reading takes a number. MCP and `ot` also accept the text forms (`ot measure sleep 7h20m`).
- **Upgrade:** an existing goal's `metric_unit` of `h:mm` becomes `format: duration`; any other unit becomes `number` with the places its entries need, up to 3.

**The value** is computed, not stored:
- `read` and `automatic`: the latest reading.
- `counted`: the latest `set` reading (or 0), plus every amount after it, ordered by `date`, then `created_at`.
- A goal that is not `total` reading a counted measure reads its running value after each reading. A `total` goal sums the amounts in its window, and a `set` inside the window starts the sum again from that value.
- Shared code: `measureValueAt(measure, readings, date)` in `measures.ts`, with a Go twin in `internal/measures`. `measures.vectors.json` holds the cases, run by both test suites.

### D3. Goals point at a measure

**New field:** `goal.metric_measure_id` (nullable string). `metric_kind` stays on the goal and still decides how the goal scores. A `total` goal still sums the readings in its own window, so two goals on one counted measure can count different windows.

**Upgrading an existing goal:**
- Any goal with a manual `metric_kind` and no `metric_measure_id` is upgraded by the first device that loads it. Not by the server: nothing on the server reads goals, and on an encrypted account it cannot copy a goal's title.
  - Make a measure with id `nameId('measure-of', <goal id>)`, the goal's title, `metric_unit` and `metric_direction`. Its kind is `counted` for `total`, `read` otherwise.
  - Set the goal's `metric_measure_id`.
  - Set `measure_id` on each of its entries. Their `mode` stays `""`: a total goal's entries are its counted measure's amounts.
- The id is derived from the goal's, so two devices upgrading offline write the same ids. Their field writes converge, and nothing is duplicated (the spec scenario).
- Writes go through `mutateMany` as one batch, labelled as the upgrade.
- Until a device has synced the upgrade, `readingsOf` falls back to `goal_id`, so results never gap. A goal on a measure also reads its entries that carry no `measure_id` (logged by an older client after another device upgraded), and the next upgrade tags them.

**Old clients:**
- An entry recorded from a goal's page keeps `goal_id` as well as `measure_id`, so an old client still sees it.
- Readings recorded from a measure's page carry `measure_id` only.

**Habit numbers:** `metric_source: "habit"` stays as it is. A goal on a habit number sets `metric_measure_id` to its reference (D5).

### D4. Automatic readings: a daily job on the server

**The job:** `internal/measures` adds `jobs.Measures`.
- **When it's due:** now while an owner's today lacks a reading, else the next day start of any owner who has an automatic measure, in the zone reminders use. Owners are found with `sync.PersonalOwnersWith` (`scope_fields`). The runner asks again after data changes, so a new measure's first reading comes within seconds.
- **What it does:** for each such owner, it writes one entry per automatic measure for each missed day in the last 7, including today, if no entry exists yet for that day.
- **Value:** the value is computed as the data stands now. A missed day's count is therefore today's count; the spec accepts this.
- **Ids:** `auto-<measure id>-<date>`. A rerun or a second server process writes the same op, so the job is idempotent.
- **Writes:** ops through `ApplyStrict` with the owner as `uid` and the reserved device `measures:auto` (history: "automatic measures"), then `NotifyApplied`. Op ids are derived from the reading's, so a rerun writes nothing new.

**Sources:**

| Source | Counts |
|---|---|
| `inbox` | Open tasks in the owner's Inbox |
| `overdue` | Open tasks in scope with a due date before today |
| `open` | Open tasks in scope |
| `done7` | Tasks completed in the 7 days ending today, in scope |
| `share7` | `done7` in scope ÷ `done7` everywhere, as a percentage (0 when nothing was done) |
| `minutes7` | Minutes of time entries on tasks in scope, in the 7 days ending today (`internal/timetrack`) |
| `since` | Days from the latest log of `auto_target_id` (a done habit day or a tally row) whose note contains `auto_match` (case-insensitive), or from the measure's creation if none |

**Scope:**
- A view names no state, so it lists open tasks. For `done7`, `share7` and `minutes7` it is read as `(query) & (open | completed)`.
- On an encrypted account the server cannot read a view's filter or a `since` word: such a measure records nothing, and the guide says so.
- A project or label is matched as the task lists match it: a project includes its sub-projects; a label matches by id.
- A view is compiled with `filter.Evaluate` using the owner's context.
- Only tasks the owner can read are counted, through the same scope reader the sync pull uses.

**Why the server:** the reading must exist when no device is open (spec), and every device must read the same number.

### D5. Habit numbers are references, not rows

**The reference:** `habit:<task id>:<number>[:<weeks>]`, where `<number>` is `streak`, `strength`, `rate`, `amount` or `value`, and `<weeks>` (1, 4 or 12) applies to `rate` and `amount`.
- A goal stores it in `metric_measure_id`.
- `isHabitNumber(ref)` tells it apart from a measure id.

**Computing it:**
- **Web:** `habitNumberSeries(ref, from, to)` in `measures.ts` calls `habits.ts`. Streak and strength come from the existing per-day history, rate from `habit-goal-trends`' kept rate, amount from tallies, and value from `metric_source: "habit"`'s reader.
- **Server:** the `internal/habits` functions, for MCP, REST and `ot`.
- **Agreement:** `measures.vectors.json` includes habit-number cases, so web and server agree.

**Nothing stored:** nothing is stored and nothing is synced beyond the habit. The pickers list them under each habit (D7).

### D6. Measures tab and a measure's page

**Goals space:**
- It gains a tab bar: **Goals** and **Measures**, with Stats to come.
- The switch (a segmented control: Goals | Measures) sits in the page header's actions, and the title names the tab. Chrome stays at 2 rows. Routes: `/goals/measures` and `/goals/measures/<id>` (a habit number's id too).
- No new sidebar destination.
- The tab is remembered per device (`createStoredValue`).

**Measures tab:**
- One list, one vertical scroller.
- Each row: icon, title, value with unit, change over the period (green when it moves in the measure's direction), and a sparkline.
- The period switch (1, 4 or 12 weeks) sits in the page header's menu, not as a new chrome row.
- On the Measures tab the header's primary action is New measure.
- Habit numbers appear only when a goal uses one, under a "From habits" group.

**A measure's page** reuses the goal page's parts:
- `GoalChart` for the chart.
- `MetricHistory` for the history and corrections.
- One input with Record (read), or Add and Set (counted). Automatic measures have no input; their settings show the source and scope.
- Fact groups (2 of the 4 allowed): **Value** (value, change, kind) and **Used by** (the goals that read it, linked).

**Goal form:** the number section gets a measure picker. Its options are existing measures, "New measure…" inline, and habit numbers grouped under each habit. It replaces typing a unit and direction for a new goal, which now come from the measure.

### D7. Assistant, REST, CLI

**REST**, in `internal/httpapi/measures.go`:

| Route | Purpose |
|---|---|
| `GET /api/v1/measures` | List measures |
| `POST /api/v1/measures` | Create a measure |
| `GET /api/v1/measures/{id}` | One measure, with `from`/`to` readings |
| `PATCH /api/v1/measures/{id}` | Update a measure |
| `POST /api/v1/measures/{id}/readings` | Record a reading |
| `POST /api/v1/measures/readings` | Record by `name` |

- Every route goes through `routes.handle` with the default policy.
- Writes are ordinary data writes: on the demo they count against its write budget, as a habit log does (not `.demoDenied()`).
- An agent token records through `record_measure` (agent_rest.go), as it logs a habit through `log_habit`.
- The in-app assistant does not offer the measure tools (`notInApp`), as with objectives: its disclosure does not name measures, and its review screen does not describe a reading.
- `{id}` may be a habit-number reference for `GET`.

**MCP**, in `internal/agenttools`:
- `read_measures.go`: `list_measures`, `get_measure`.
- `write_measures.go`: `record_measure`, `create_measure`.
- Writes are `ApplyStrict` with the assistant's author.

**`ot`**, in `internal/cli/cmd_measures.go`:
- `ot measures`
- `ot measure <name> <value> [--add] [--date] [--note]`

**Name matching**, as `ot` and MCP match habits: case-insensitive prefix or word match. One match proceeds; several give 400 with the list; none gives 404.

### D8. The guide

`docs/measures.md`, under 600 words, with `screens: [goals-measures, measure]`:
1. What a measure is, against a goal or a stat.
2. The three kinds, with one example each (Body weight, Savings, Overdue #admin).
3. Recording and adding, on a phone and offline.
4. Automatic sources and scopes, and no back-fill.
5. Habit numbers.
6. Using a measure in a goal.

`goals.md` gets one line and a link; `mcp.md` and `cli.md` get the tools and commands.

## Data model impact

All additive; defaults keep today's behaviour.

| Entity | Change |
|---|---|
| `measure` | New: the fields in D2 |
| `goal_metric_entry` | + `measure_id` (nullable string), `mode` (string, `""`) |
| `goal` | + `metric_measure_id` (nullable string) |

- **Regeneration:** regenerate the op schema (`UPDATE_OP_SCHEMA=1`), the v1 surface and OpenAPI. Add `measure` to `collections.go`, `uniqueIDs`, the e2ee content fields, the export and the trash.
- **No dependency.** Image size is unchanged. Memory: the job holds one owner's open tasks at a time, as the digest does.

## Risks / Trade-offs

- **The upgrade writes on load.** The first device after the update writes a few ops per manual goal. They're idempotent and tiny. The fallback in `readingsOf` covers the window before they sync.
- **A missed day's automatic reading is counted late** (D4). For overdue and inbox counts that can differ from what that morning held. The alternative is keeping task history snapshots, which is too much for a counter. The spec says so.
- **Habit numbers on the server must match the web.** The shared vectors (D5) hold them to it, as `habits.vectors.json` does today.
- **The tab bar in the Goals space** changes its header. It stays within 2 chrome rows by replacing the title row, not adding one. Shots at 1280 and 390 confirm this.
