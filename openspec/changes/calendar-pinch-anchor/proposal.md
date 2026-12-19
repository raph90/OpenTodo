# Proposal

## Why

When two fingers spread around a time in Day or Week, the grid can drift if it redraws between finger movements. On a device with both touch and a mouse, a mouse press can also cancel a finger's hold on a habit block.

## What Changes

- Keep the minute at the initial midpoint in place for the whole pinch.
- Let a second finger cancel a habit hold, but ignore unrelated mouse or pen input when deciding whether that hold counts.
- Verify pinch behavior on iOS Safari and Android. Neither device check has run.

Out of scope: wheel normalization and release outside the grid (already handled), changing drag cancellation, new zoom controls, and changes to saved preferences. This follows up on raph90/OpenTodo#47, not a separate item in `ROADMAP.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `time-blocking`: Define how a pinch holds its initial time and how a second touch affects a habit menu.

## Impact

Only the web calendar's `useGridZoom.ts`, `habitBlock.tsx` and their tests need behavior changes. No API, data, sync or dependency changes.
