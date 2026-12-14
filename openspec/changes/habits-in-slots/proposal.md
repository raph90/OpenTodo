# Proposal

## Why

By Due date, Today already lists a habit timed inside a slot under that slot. The Day and Week calendar drew the same habit as a separate block on top of the slot, and a habit instance dropped onto a slot snapped back (Copilot review of #42, C13, C14, C16). The owner confirmed on 2026-12-14 that a habit inside a slot should show within it.

## What Changes

- On Day and Week, a timed habit (today's habit, one of its instances, a later day's occurrence, or a day's check-in record) whose start falls inside a slot is a row of that slot, after its tasks, with its time, and not a block of its own. Today's habit and today's pending instances check in from the row's circle; the title opens the habit.
- A habit's block or instance dropped on a slot lands at that time, and so joins the slot, instead of snapping back. A task dropped on a slot is still added to it.

ROADMAP: no row. No op change, no new environment variable.
