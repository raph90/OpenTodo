# Proposal

## Why

Checking in a habit can save a number on its history, but cannot record a reading on an existing measure. Someone who tracks weight and body fat must leave the check-in and enter each reading separately.

## What Changes

- Choose several personal measures when editing a habit. Each can start blank or suggest a preset.
- Offer those fields at each check-in. Let the person change or skip any suggestion and save the selected readings together.
- Keep separate instances separate, even on the same day. Preserve habit history and goals that use the habit's own number.
- Out of scope: migrating old values, changing how habits recur, or changing assistant and CLI check-in inputs. This is a fork request, not a new `ROADMAP.md` milestone.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `measures`: record readings or counted amounts from individual habit check-ins.

## Impact

The web habit editor and check-in surfaces gain optional fields. Private link settings sync through ops; submitted readings appear in existing measure history. No new dependency, API route or mandatory configuration.
