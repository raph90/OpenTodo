# Proposal

## Why

A habit can hide a task from today's plan, lose the list's selection and drag cues, or show a different outcome on a phone. Reaching an amount goal can also leave a moved entry behind. These fixes follow up on `habits-home` and `habit-targets` in `ROADMAP.md`.

## What Changes

- Respect filter display choices and preview the destination before a drop.
- Count a represented occurrence only once against the Today limit.
- Keep personal ordering available without granting rights to edit a shared habit.
- Show keyboard selection in Upcoming.
- Match phone marks to the habit deck.
- Clear moved entries due today when the amount reaches its goal, with one Undo.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: align list rows and today's check-ins across web views.

## Impact

The web lists, phone summary and local amount action change. New settings, project permissions, schema changes, native screens and new dependencies are out of scope.
