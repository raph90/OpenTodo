## Why

The 250 ms hold (completion-hold) still reads as too fast: the owner cannot see the struck row before it leaves.

## What Changes

- The struck row holds for 800 ms instead of 250 ms, so the whole sequence takes 1.2 s. Reduced and no motion are unchanged. The hold is a still pause, not a transition: every animation in the sequence stays within the 400 ms moment, and the motion-token test leaves the hold out of its 400 ms cap.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: the completion hold is 800 ms.
