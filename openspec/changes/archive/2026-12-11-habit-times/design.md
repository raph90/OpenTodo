## Context

A habit is a repeating task flagged `habit`. Each scheduled day is kept by a *day record*: a task with the habit's `series_id` (`opsync.IsRecordOf`), its date the day, marked done, `tiny` or `skipped`. Streaks, strength, the grid, the server's numbers (`internal/habits`) and MCP read only day records. An amount habit also has `habit_tally` rows, one per device and day, summed into the day's amount; the day record is written once the amount is reached (habit-targets D2).

The habit form writes the habit's times as reminders: "Remind at" is a relative reminder at the due time (`habitReminderId`), "Also at" up to five more with positive offsets (`habitExtraReminderId(task, n)`, `MAX_REMIND_ALSO = 5`, upstream #2459). The fork draws a row in Today and a block in the calendar at each of those times (habit-reminder-instances, `remindTimeOf`/`remindAlsoOf`, `HabitInstances`). A plain habit's check-in keeps the day and every row goes; an amount habit's check-in adds a step and the earliest row goes.

## Goals / Non-Goals

Goals: times separate from reminders; each time an instance that is checked in, done tiny, skipped, moved within its day or put in a slot on its own; the day kept only when every instance is done; reminders relative to the times and quiet for an instance that is done.

Non-goals: moving an instance to another day; a reminder setting per time; nudges between times; instances in MCP or `ot`; changing what a day record is.

## Decisions

### D1. `habit_times`
A new synced task field `habit_times`: a sorted list of distinct "HH:MM" times, at most 6 (1 + `MAX_REMIND_ALSO`), plaintext like `due` (not content). When set, its first time is the habit's due time. Empty means "not set": the habit has no instances, and its reminder times keep their old meaning (D8). A habit with zero or one time behaves exactly as before this change; everything below applies from two times.

### D2. `habit_instance` entity
A new synced entity, beside `habit_tally`, never a task:

| field | |
|---|---|
| `series_id` | the habit (its lineage piece, as a day record) |
| `date` | the day |
| `time` | the set time it stands for, "HH:MM" |
| `moved_to` | "HH:MM" or null: the time it was moved to that day |
| `outcome` | `open`, `done`, `tiny` or `skipped` |
| `completed_at` | when it was done, tiny or skipped (Unix ms) or null |
| `created_at`, `deleted_at` | as `habit_tally` |

Its id is `NameID('habit-instance', series_id:date:time)`, the same on every device, so two devices checking in the same instance converge. It resolves to the habit's scope as a tally does (`habittally.go` pattern); `series_id`, `date` and `time` never change. *Why not a task:* every task with the habit's `series_id` is a day record to the stats, and any other task row would leak into lists, search, counts, MCP and `ot`.

The two habit record schemas (`habit_tally` and `habit_instance`) move out of `internal/sync/ops.go` into `internal/sync/habitschema.go`, merged into `Schema`, so `ops.go` stays within its line limit. The generated op schema is regenerated (`UPDATE_OP_SCHEMA=1`).

### D3. A day's instances and its state
For a habit with two or more times, a day's instances are its set times; each has an instance record or not. An instance is *pending* without a record or with outcome `open` (moved), *done* with `done` or `tiny`, *skipped* with `skipped`.

- Check in an instance: write its record `done` (or `tiny`). When every set time of the day has a done instance, the day record is written in the same batch, `tiny` when any instance was tiny, else done; the habit then moves on as a check-in does.
- Skip an instance: write it `skipped`. The day can no longer be kept; no day record is written, so the day ends missed. (Skipping is how the user says "failed"; the data model has no failed state.)
- "Skip this day", and Done, Tiny, Skipped and Clear on a past day, act on the whole day: the day record as now; Done and Tiny also write every instance done/tiny, Clear deletes the day's instance records.
- Undo of an instance check-in removes the instance record and, if it completed the day, the day record.
- A record whose time is no longer a set time (the times were edited) still counts for its day if done or moved, and is ignored for later days.
- A partly done day reads as a share (done of set times) wherever the day is drawn; once the day is over and not kept it is missed for streaks and strength (D6).

An amount habit keeps its tally rules: its times only place its rows and reminders, its check-in adds a step, and no instance records are written for it.

### D4. Moving and slotting an instance
Moving an instance (dragging its row or calendar block, or its menu's Move to…) writes its record with `moved_to` and outcome `open`, same day only. Undo, or moving it back to its set time, clears `moved_to`. Putting an instance in a slot adds its instance id to the slot's `task_ids` (writing an `open` record first so the id exists), as adding a task does; taking it out removes it. A slotted instance is drawn under the slot (today-slot-rows, habits-in-slots) and counts when checked in there. Instances nobody placed still join a slot by their time (habits-in-slots). An amount habit writes no instance records (D3), so its rows are not moved or slotted one by one; they still join a slot by their time.

### D5. Reminders
The form's one Remind setting (off, at the time, 5, 10, 15, 30 minutes before) writes one relative reminder per time with the existing fixed ids: the first at the due time's offset (`habitReminderId`), the others `habitExtraReminderId(task, n)` with offset `(time − due) − before`; removed times delete their rows. The setting is read back from those rows, so it needs no field. The push service only stays quiet: before firing a habit's reminder for time *n* on a day, it looks up that day's instance record for the time, and a done, tiny, skipped or moved instance is not fired (the firing is recorded dismissed). A moved instance's reminder at its new time is a one-off absolute reminder written by the device in the same batch as the move (id `NameID('habit-instance-reminder', instanceId)`, at `moved_to − before`), deleted on move-back, check-in or skip. Nothing else in the push service changes.

### D6. Drawing
- Today: a row per pending instance at its time (`moved_to` or set), the habit's card always (today-habit-cards) with its share filled and "2/3"; the card's tap and its menu act on the next pending instance (earliest time). Done instances leave the list.
- Calendar: a block per instance at its time; done ones stay as completed blocks, skipped ones struck through; a drag moves the instance (same day); the habit block menu (habit-calendar-menu) acts on that instance. Future days project blocks at the set times.
- Habits page: a partly done day is the share-filled `DayMark` with a "2 of 3" label, pending today and missed after; today's board mark and its menu act on the next instance; earlier days' menus act on the whole day (D3).
- Phone: the same, as phone rows.

### D7. The form
"Remind at" and "Also at" become **Times** (add, edit, remove; sorted; distinct; at most 6) and **Remind** (D5). No time keeps the part-of-day and anytime choices. Saving writes `habit_times`, the due time (the first time) and the reminder rows in one batch.

### D8. No migration
A habit gains instances only when its form saves Times (`habit_times`, two or more). Until then its reminder times keep their old meaning: nudges that give Today rows and calendar blocks, and one check-in keeps the whole day (fork: habit-reminder-instances). `habitTimesOf` still reads the reminder-derived times for display; `hasInstances` is true only when `habit_times` is set (and the habit has no daily amount), and every place that acts on instances (Today rows and card, instance check-in, move, whole-day choices, taking back) goes through it. The server's instance check (D5) reads only `habit_times`. An older device that knows no `habit_times` keeps showing the same times.

### D9. Server
`internal/sync`: the field and the entity (D1, D2) with its resolver. `internal/push`: the instance check (D5). `internal/habits`: unchanged (it reads day records). MCP and `ot`: unchanged.

## Risks / Trade-offs

- A fork-only data model: upstream keeps extra habit times as reminders (#2459); later upstream changes to the habit form or reminders will conflict. Mitigation: the reminder rows keep upstream's ids and meaning, so upstream code still reads them.
- An instance id in a slot's `task_ids` is not a task: slot code that looks ids up in the task table must skip what it cannot find (it already skips deleted tasks).
- Editing times mid-day: today's records keep their old times (D3), which can briefly show an extra instance; the next day is clean.
