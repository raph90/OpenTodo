# Proposal

## Why

A task opened from Today on a phone has no project breadcrumb. Tapping the project edits its assignment instead of opening the project, and the existing parent action does not name its target.

## What Changes

- Offer “Open project” next to “Open parent task” in the task page menu on desktop and phone. Name each available destination.
- Keep property editing, breadcrumbs and Back intact.
- Exclude the docked panel, public pages, native apps and changes to task relationships. This addresses OpenTodo Improvements task `2ef012f0-6769-45ed-922b-f7e503505e1c`, not a separate item in `ROADMAP.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: Navigate from a task page to its project or immediate parent through the task menu.

## Impact

The two web task pages share one menu. No API, data, dependency or deployment changes.
