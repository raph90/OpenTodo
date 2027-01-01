## Why

An assistant can create activities, measures and stats and log them, but cannot fix a mistake or wire them together: it cannot change or remove a log, a reading, a measure or a stat, make an effort stat, or connect a habit, task, label, project or measure to a stat. Someone who tells their assistant what they ate needs all of that, so the assistant can set the workflow up and keep it right.

## What Changes

- Connections: `list_effects`, `add_effect`, `update_effect` and `remove_effects` read and write any effect the app makes: an activity onto a measure, goal or stat; a habit, task, label, project or measure onto a stat (with its trigger, threshold and daily cap, or as a holding action); a habit onto a measure (a reading asked at check-in, with a suggested value).
- Stats: `create_stat` and `update_stat` cover every kind (effort, measured from an activity or a measure, composite) and every setting (baseline, how long changes last, bands, icon, colour, how a measure is read and fades); `trash_stat`.
- Measures: `update_measure`, `trash_measure`, `update_measure_reading` and `remove_measure_reading`.
- Activities: `trash_activity`; `list_activity_logs`; `update_activity_log` (amount, note) and `remove_activity_log`; `log_activity` takes a note.
- Everything goes through the operation log as the app's own actions do, is undoable with `undo_write`, and moves to the Trash rather than being deleted.

Goals (create, edit, links, entries) follow in their own change.

## Capabilities

### New Capabilities

### Modified Capabilities
- `mcp-server`: tracking writes.

## Impact

`internal/agenttools` (new tools, `create_stat`/`update_stat`, `log_activity`), the MCP guide (`docs/mcp.md`), the generated tool list. No schema change, no new dependency.
