# Design

## Context

An activity already has a task id. The activity page reads amounts from tallies, while the running indicator opens a task panel.

## Goals / Non-Goals

**Goals:** Keep offline timer behavior identical for tasks and activities.

**Non-Goals:** No second timer, time-to-unit conversion or new storage.

## Decisions

- D1. Use the activity id with existing time entry operations and reuse `TimeTab`. This preserves single-timer repair and leaves amount history alone. Close only the activity's own running entry when deleting it.
- D2. Under the workspace time switch, reuse the row action pattern and the existing time controls on the activity page. Keep one scroll region, no new header row or shortcut, and the original log button. No new layout or pattern.
- D3. Use the activity route for the running indicator on desktop and phone. Leave Focus and plain task navigation intact.

## Risks / Trade-offs

Grouped rows can show one activity twice. Derive both controls from the same running entry rather than local button state. Verify totals against Today, Statistics and CSV.
