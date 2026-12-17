# Proposal

## Why

Inbox and Today stay above the project list on tall desktops. Scrolling them out of view gives long project lists more room without hiding the workspace or account controls.

## What Changes

- Scroll the space switch, destinations and More with the sidebar groups at every desktop height, as on short windows today.
- Keep the workspace header, Schedule and footer in their current positions. Destination order, settings and the phone tab bar are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: remove the desktop exception to the shared sidebar scroller.

## Impact

Web sidebar, its layout tests and interface documentation only. No dependency, data or API changes. This fork task has no separate roadmap milestone.
