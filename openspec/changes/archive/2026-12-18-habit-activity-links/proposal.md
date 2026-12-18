# Proposal

## Why

People currently record the same habit completion twice. This fork request extends the Habits area of ROADMAP.md, not a scheduled upstream item.

## What Changes

- Link a habit to an activity privately.
- Log one usual serving only when the full daily goal is met. Offer “Also check in this habit” per link, off by default. A direct or task-generated log then completes the whole day without logging again.
- Take back the generated entry on reopen or Undo, preserving independent logs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: record a linked habit completion offline and across devices.

## Impact

Web editing, completion planning, undo and Go writes. No backfill, new routes, dependencies or changes to shared task content.
