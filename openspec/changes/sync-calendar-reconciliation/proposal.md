# Proposal

## Why

Hiding a meeting from Today on one phone should not hide it everywhere. Hiding it across the account should not erase a choice made on that phone.

## What Changes

- Offer both scopes from Today and name the scope on each hide and restore action.
- Apply both filters to Today, including events shown among tasks. Keep the device filter out of other views.
- Keep fine zoom steps, the reset action and drag protection. Show the drop time before the title. Keep empty time cells out of task rows and respect the deadline display setting.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `today-agenda`: distinguish the account hide list from the device's Today hide list and restore them independently.

## Impact

This reconciles the upstream release with existing fork behavior; it does not advance a separate roadmap item. No calendar-provider edits, API changes, schema changes, new dependencies or settings migrations are in scope.
