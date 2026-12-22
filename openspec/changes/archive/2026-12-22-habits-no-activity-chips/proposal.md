# Proposal

## Why

The owner asked to remove the activity pills from the Habits screen (2026-12-22): activities have their own tab, a page each and "Log activity…", and the chip row crowds the habits.

## What Changes

- **BREAKING** (screen only): the Habits screen, on desktop and phone, no longer shows the activity chip row. Activities are still logged from the Activities tab, an activity's page and "Log activity…".
- The Activities guide opens from the tab and an activity's page, no longer from the chip row.
- The open change `activity-open-plus` carries the same wording for "Logging an activity", so either archives first.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: "Logging an activity" and "Activities guide" lose the Habits screen's chip row.

## Impact

Web only: `ActivityChips.tsx` removed, `HabitsScreen.tsx`, `phone/screens/PhoneHabits.tsx`, `habits/shared.ts`, the activities story; tests moved from the chips to the Activities tab rows. No op, API or dependency changes.
