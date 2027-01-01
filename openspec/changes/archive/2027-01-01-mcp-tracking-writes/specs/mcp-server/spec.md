## ADDED Requirements

### Requirement: Tracking writes
With writes allowed, the MCP server SHALL offer tools to read and change everything the Goals space's activities, measures and stats hold, each change written through the operation log as the app's own action writes it, one undo entry per call, and nothing deleted for good (a trashed item keeps its effects and logs and comes back with them).

- **Connections.** `list_effects` SHALL list live effects, filtered by source or target, each with its id, source and target (kind, id, name as untrusted text), amount, trigger, threshold, daily cap, whether it holds, weight and suggested value. `add_effect` SHALL accept only the pairs the app offers: an activity onto a measure, goal or stat (an amount per unit logged, never zero); a habit onto a stat with trigger `done`, `tiny` or `missed`; a task onto a stat; a label or project onto a stat with trigger `done` or `overdue`; a measure onto a stat `over` or `under` a threshold; any of those sources as a holding action of a measured stat (amount 0); a habit onto a read or counted measure, asked at check-in, with an optional suggested value (one link per habit and measure). Points on a stat SHALL be non-zero; a daily cap SHALL be zero or more. `update_effect` SHALL change an effect's amount, trigger, threshold, cap or suggested value under the same rules; `remove_effects` SHALL remove up to the per-call limit. A stat's members SHALL stay written by `update_stat` only.
- **Stats.** `create_stat` SHALL make an effort stat (baseline, lasts `days`, `weeks` or `months`), a measured stat reading an activity's rate or a measure (`read` `estimate` or `average`, `fade`, `floor`, `zero`, `hundred`), or a composite; `update_stat` SHALL change any of them, and the title, icon, colour and bands (four numbers rising from 0 to 100) of any. `trash_stat` SHALL move a stat to the Trash.
- **Measures.** `update_measure` SHALL change what `create_measure` sets, never the kind; `trash_measure` SHALL move a measure to the Trash. `update_measure_reading` SHALL correct a reading's value, date (never after today) or note, and `remove_measure_reading` SHALL remove it; an automatic measure's readings SHALL be refused.
- **Activities.** `trash_activity` SHALL move an activity to the Trash. `list_activity_logs` SHALL list an activity's logs in a date range, newest first, each with its id, date, amount, note and, for a log written by another activity, that activity. `update_activity_log` SHALL change one log's amount or note as the History's editor does; a log written by another activity SHALL be refused, naming it. `remove_activity_log` SHALL remove one log. `log_activity` SHALL take a note.

#### Scenario: Wire up takeaway
- **WHEN** the assistant adds an effect from the activity Takeaway onto the stat Nutrition with amount -10
- **THEN** each takeaway logged moves Nutrition down by 10 points per usual serving, as an effect added in the app does

#### Scenario: A wrong pair
- **WHEN** the assistant adds an effect from a habit onto a goal
- **THEN** it is refused as invalid input and nothing changes

#### Scenario: Fix a log
- **WHEN** the assistant changes yesterday's log of Fish from 150 to 200 g
- **THEN** that log says 200 g, the day's total and every effect follow, and `undo_write` puts it back

#### Scenario: Trash a stat
- **WHEN** the assistant trashes the stat Protein
- **THEN** it leaves the Stats tab and its effects do nothing, and restoring it from the Trash brings them back
