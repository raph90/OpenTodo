## Why
Daily totals alone cannot preserve notes on individual completions.

## What Changes
Each activity addition in the app SHALL have a distinct history entry. The amount dialog SHALL accept an optional note. The activity page SHALL show logged amounts and notes by day. One-tap logging and Undo SHALL remain available.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `activities`: Activity log entries

## Impact
Use a distinct tally key per app addition with a device prefix and random suffix. Store an optional content-protected note. Keep old totals and other devices intact. Reduce newest local entries first on daily corrections.
