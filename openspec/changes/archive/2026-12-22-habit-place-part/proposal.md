# Proposal

## Why

The owner dropped "Check your finances", an evening habit at 19:00, on Today and chose 09:00. It was placed, but listed at 09:00 under This Evening: hidden with parts of the day off, and in the wrong part with them on (2026-12-22). Only a habit with no time left its own part when placed.

## What Changes

- A habit placed or moved today is listed on Today by its new time, for a habit with a time and for each instance of a habit with several times, as an untimed habit already was. Its own part stays for other days.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: where a placed habit is listed on Today.

## Impact

Web only: `habitEntries` in `web/src/lib/dayTimeline.ts`, tests in `habitPlace.test.ts`. No op, API or dependency changes.
