## Why

A habit checked in on the desktop showed filled on the phone's Habits screen but stayed under its part of the day instead of moving to Done today. The screen keeps a habit settled while it is open where it is, so its take-back stays under the thumb; it also kept habits settled on another device and synced in, since it could not tell them apart. A phone that resumes the app, or opens it from its cache before sync, sees every synced check-in that way.

## What Changes

- Only a habit checked in, skipped, failed or set **on this device** while the screen is open stays where it is until the screen opens again.
- A habit settled on another device and synced in moves to Done today or Skipped / Failed at once, on the Habits screen (desktop and phone) and in Today's strip.

## Capabilities

### Modified Capabilities

- `habits`: "Skipped or failed today" keeps in place only what was settled on this device.

## Impact

`web/src/app/habits/DoneToday.tsx` (`useSeenOpen`); new `web/src/lib/habitTouched.ts` (`settledHere`), used by `habitUndo.ts`, `AmountDialog.tsx` and a reminder's Done (`lib/shellActions.ts`) for writes to today that make an entry. No data or server change.
