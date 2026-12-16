## Context
Daily totals alone cannot preserve notes on individual completions.

## Goals / Non-Goals
Activity log entries. Preserve existing synced history.

## Decisions
Use a distinct tally key per app addition with a device prefix and random suffix. Store an optional content-protected note. Keep old totals and other devices intact. Reduce newest local entries first on daily corrections.

## Risks / Trade-offs
Test previous data alongside new behavior and verify on narrow screens.
