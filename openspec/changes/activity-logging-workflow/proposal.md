# Proposal

## Why

A person can log yesterday's activity but cannot confirm yesterday with a habit created today. Reading a weekly rate also gives no clue which logs counted when the score did not change.

## What Changes

Deliver the following changes together in one fork pull request:

- Set a habit's history start without moving its next occurrence.
- Open the existing amount, day and note dialog from an activity's "+".
- Treat avoidance slips and earlier failures consistently, keeping skips excused.
- Show the daily amounts behind rolling readings, including the first reading.
- Link activities using fixed amounts by default or proportional amounts. Preview past logs and match existing entries before applying links.
- Let people add individual action cards to existing dashboards and saved views. Mix them with existing content or use cards alone without a task filter. Nutrition is an example, not a new destination.
- Prevent horizontal swipes from changing dates in the phone calendar. Keep vertical scrolling and explicit navigation.

This fork plan extends `ROADMAP.md` items `habits-home`, `habits-assistant` and `habits-complete`. It includes the companion `habit-start-date` change. The dashboard and activity extensions have no dedicated roadmap row.

Out of scope: a dedicated logging dashboard, new view types, arbitrary scripts, automatic meal recognition, new dietary rules, changes to existing accounts on deployment and new native screens.

## Capabilities

### New Capabilities

- `activity-logging-workflow`: shared rules for recording, confirming and explaining activity amounts from different places.

### Modified Capabilities

The combined change covers `habits`, `activities`, `stats`, `custom-views` and `time-blocking`.

## Impact

The steps affect the web app, synced task and view data, private links and calculation parity with Go. Extend existing interfaces without new routes, dependencies, mandatory settings or incompatible op changes. This proposal makes no live writes.
