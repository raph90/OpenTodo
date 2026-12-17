## Context

`HabitPage` already computes `habitStats` from the device's live records and logical date. Its `Tiles` renders today's amount under “Last 30 days”. `LogToday` has the action but not the tally.

## Goals / Non-Goals

Show today's count at the point of logging. Do not change any write, goal calculation, other screen or habit type.

## Decisions

Move the daily amount from the recent-history tile to the existing log row and format it with `amountText`. Retain the tile's period summary for weekly and monthly targets. Showing the amount twice would still label one copy as historical. Keep the existing wrapping row; no new panel, navigation, shortcut or scroll region. No new pattern or story is needed. No data model or dependency changes.

## Risks / Trade-offs

A long unit may wrap on a phone. Keep the text in normal flow so the log button stays reachable.
