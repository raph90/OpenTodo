## Why

A completed task leaves the list within 400 ms, which the owner finds too quick to see what they just did. They asked for about 250 ms more.

## What Changes

- After the strike-through and fade, the departing row holds, struck, for 250 ms (`--duration-hold`) before it collapses. The sequence takes 650 ms in all.
- Undo during the hold works as during the rest of the sequence.
- Reduced motion (a 120 ms fade) and no motion (instant) are unchanged. The moment duration itself stays 400 ms for everything else.

## Capabilities

### New Capabilities

### Modified Capabilities
- `task-list-presentation`: the completion sequence holds the struck row for 250 ms before it collapses.

## Impact

Web only: `web/src/index.css` (`--duration-hold`, the departing row's collapse delay), `web/src/app/motion.ts` (`holdMs`, the departure timer).
