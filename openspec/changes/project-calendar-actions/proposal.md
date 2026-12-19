# Proposal

## Why

Phone project cards can undercount work or name the wrong next task. Task menus and calendar panels can lose the current destination after sync or a change of selection.

## What Changes

- Count deferred and Someday work in project progress, without changing Area counts.
- Compare due times across zones and break ties by list order.
- Remove unavailable parents and dismiss the phone menu before returning to a project.
- Follow a synced project move without widening the editor's project choices.
- Offer Clear only when it changes the task's priority.
- Keep the current task open when a calendar slot or event gains selection.
- Use the tablet panel default in all four calendar views.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: task destinations and calendar selection.
- `phone-ui`: project cards and the tablet default in calendars.
- `priority-names`: clearing a named priority.

## Impact

Advances `tablet-shells` in `ROADMAP.md`. Changes only web presentation and navigation. No new preferences, task sorting modes, access rights, API routes, dependencies or storage changes.
