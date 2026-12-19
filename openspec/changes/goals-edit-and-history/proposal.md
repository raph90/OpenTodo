# Proposal

## Why

Goal edits can lose an explicit choice when a displayed default differs from the saved value.
Navigation can also lose the current tab because several lists share `/goals`.
These fixes follow up on #103 and #109, not a new ROADMAP.md item.

## What Changes

- Keep the phone heading and sticky title readable when a goal has an icon.
- Save an explicit start date or Average source change without reverting unrelated synced fields.
- Keep the selected list with its history entry through overlays, Focus and iPhone Back.
- Separate deliberate tab selections from links, including when a deletion finishes after Back.
- Keep focus on a tab during keyboard navigation and on the new heading after drawer navigation.

## Capabilities

### New Capabilities

- `goal-editing`: preserve displayed values and explicit choices in goal details and forms.

### Modified Capabilities

- `app-shell`: restore Goals list entries without changing the device preference or stealing focus.

## Impact

Touches the web goal forms, page header use, router, device storage and shell navigation.
No new routes, data fields, dependencies or environment variables. Goal calculations, new
layouts and syncing tab preferences between devices are out of scope.
